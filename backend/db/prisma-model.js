const { prisma } = require('./index');

const operators = {
  $in: 'in',
  $not: 'not',
  $ne: 'not',
  $gte: 'gte',
  $gt: 'gt',
  $lte: 'lte',
  $lt: 'lt',
  $contains: 'contains',
  $startsWith: 'startsWith',
  $endsWith: 'endsWith',
};

function coerceId(value) {
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  return value;
}

function translateFilter(filter = {}) {
  const where = {};
  for (const [originalKey, rawValue] of Object.entries(filter || {})) {
    if (originalKey === '$or' || originalKey === '$and') {
      where[originalKey === '$or' ? 'OR' : 'AND'] = rawValue.map(translateFilter);
      continue;
    }
    const key = originalKey === '_id' ? 'id' : originalKey;
    const value = /(^id$|_id$)/.test(key)
      ? (Array.isArray(rawValue) ? rawValue.map(coerceId) : coerceId(rawValue))
      : rawValue;
    if (value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)) {
      const entries = Object.entries(value);
      if (entries.some(([operator]) => operator.startsWith('$'))) {
        const translated = {};
        for (const [operator, operand] of entries) {
          if (operators[operator]) {
            translated[operators[operator]] = operator === '$in' && /(^id$|_id$)/.test(key) ? operand.map(coerceId) : operand;
          }
        }
        if (Object.keys(translated).length) where[key] = translated;
        continue;
      }
    }
    where[key] = value;
  }
  return where;
}

function cleanData(data, fields) {
  const source = data?.$set || data || {};
  return Object.fromEntries(
    Object.entries(source)
      .filter(([key, value]) => fields.includes(key) && key !== 'id' && key !== '_id' && value !== undefined && !(/_id$/.test(key) && value !== null && typeof value === 'object'))
      .map(([key, value]) => [key, /_id$/.test(key) ? coerceId(value) : value]),
  );
}

function normalizeRecord(record, config, populateFields = []) {
  if (!record) return record;
  const values = Object.fromEntries(Object.entries(record).map(([key, value]) => [
    key,
    typeof value === 'bigint' ? (Number.isSafeInteger(Number(value)) ? Number(value) : String(value)) : value,
  ]));
  const output = { ...values, _id: record.id };
  for (const field of populateFields) {
    const relation = config.relations?.[field];
    if (relation && Object.hasOwn(output, relation)) {
      output[field] = normalizeRecord(output[relation], config.relationModels?.[field] || {}, []);
      delete output[relation];
    }
  }
  if (config.delegateName && output.id !== undefined) {
    Object.defineProperty(output, 'save', {
      enumerable: false,
      value: async function save() {
        const saved = await prisma[config.delegateName].update({
          where: { id: output.id },
          data: cleanData(output, config.fields),
        });
        return normalizeRecord(saved, config);
      },
    });
  }
  return output;
}

function createPrismaModel(delegateName, config) {
  const delegate = prisma[delegateName];
  const modelConfig = { ...config, delegateName };
  const toWhere = (filter) => {
    const allowed = new Set([...config.fields, 'id', '_id']);
    const safe = {};
    for (const [key, value] of Object.entries(filter || {})) {
      if (key === '$or' || key === '$and') {
        safe[key] = value.map((part) => Object.fromEntries(Object.entries(part).filter(([field]) => allowed.has(field))));
      } else if (allowed.has(key)) {
        safe[key] = value;
      }
    }
    return translateFilter(safe);
  };

  class Query {
    constructor(execute, projection = null) {
      this.executeQuery = execute;
      this.projection = projection;
      this.populateFields = [];
      this.orderBy = config.orderBy;
      this.take = undefined;
      this.skipCount = undefined;
      this.distinctField = undefined;
    }

    populate(field, selection) {
      for (const path of String(field).split(/\s+/).filter(Boolean)) {
        this.populateFields.push({ field: path.split('.')[0], selection });
      }
      return this;
    }

    sort(order) {
      if (typeof order === 'string') {
        const descending = order.startsWith('-');
        this.orderBy = { [order.replace(/^-/, '')]: descending ? 'desc' : 'asc' };
      } else if (order && typeof order === 'object') {
        this.orderBy = Object.fromEntries(Object.entries(order).map(([key, value]) => [key, value === -1 ? 'desc' : 'asc']));
      }
      return this;
    }

    limit(count) {
      this.take = Math.max(0, Number(count) || 0);
      return this;
    }

    skip(count) {
      this.skipCount = Math.max(0, Number(count) || 0);
      return this;
    }

    select(fields) {
      this.projection = fields;
      return this;
    }

    distinct(field) {
      this.distinctField = field;
      return this;
    }

    async exec() {
      const include = {};
      for (const { field, selection } of this.populateFields) {
        const relation = config.relations?.[field];
        if (!relation) continue;
        const selected = typeof selection === 'string' ? selection.split(/\s+/).filter(Boolean) : [];
        include[relation] = selected.length
          ? { select: { id: true, ...Object.fromEntries(selected.map((name) => [name, true])) } }
          : true;
      }
      const args = {
        where: toWhere(this.executeQuery.filter),
        ...(this.orderBy ? { orderBy: this.orderBy } : {}),
        ...(this.take !== undefined ? { take: this.take } : {}),
        ...(this.skipCount !== undefined ? { skip: this.skipCount } : {}),
        ...(Object.keys(include).length ? { include } : {}),
        ...(this.distinctField ? { distinct: [this.distinctField] } : {}),
      };
      let result = await this.executeQuery.run(args);
      const requestedPopulates = this.populateFields.map(({ field }) => field);
      if (Array.isArray(result)) {
        result = result.map((record) => normalizeRecord(record, modelConfig, requestedPopulates));
      } else {
        result = normalizeRecord(result, modelConfig, requestedPopulates);
      }
      const records = Array.isArray(result) ? result : result ? [result] : [];
      for (const { field, selection } of this.populateFields) {
        const customPopulate = config.customPopulates?.[field];
        if (customPopulate) {
          for (const record of records) {
            record[field] = await customPopulate(record[field], selection);
          }
        }
      }
      if (this.projection && result) {
        const project = (record) => {
          if (!record || typeof record !== 'object') return record;
          const copy = { ...record };
          if (typeof this.projection === 'string') {
            const fields = this.projection.split(/\s+/).filter(Boolean);
            const included = fields.filter((field) => !field.startsWith('-'));
            const excluded = fields.filter((field) => field.startsWith('-')).map((field) => field.slice(1));
            if (included.length) {
              for (const key of Object.keys(copy)) {
                if (key !== 'id' && key !== '_id' && !included.includes(key)) delete copy[key];
              }
            }
            for (const key of excluded) delete copy[key];
          } else {
            const exclusions = Object.entries(this.projection).filter(([, value]) => value === 0).map(([key]) => key);
            for (const key of exclusions) delete copy[key];
          }
          return copy;
        };
        result = Array.isArray(result) ? result.map(project) : project(result);
      }
      if (this.distinctField && Array.isArray(result)) return result.map((record) => record[this.distinctField]);
      return result;
    }

    then(resolve, reject) {
      return this.exec().then(resolve, reject);
    }
  }

  const model = {
    find(filter = {}, projection = null) {
      const query = new Query({ filter, run: (args) => delegate.findMany(args) }, projection);
      return query;
    },

    findOne(filter = {}, projection = null) {
      return new Query({ filter, run: (args) => delegate.findFirst(args) }, projection);
    },

    findById(id, projection = null) {
      return this.findOne({ id: Number(id) || id }, projection);
    },

    async create(data) {
      return normalizeRecord(await delegate.create({ data: cleanData(data, config.fields) }), modelConfig);
    },

    async insertMany(items = []) {
      const data = items.map((item) => cleanData(item, config.fields));
      return delegate.createMany({ data });
    },

    async findByIdAndUpdate(id, update) {
      try {
        const record = await delegate.update({
          where: { id: Number(id) || id },
          data: cleanData(update, config.fields),
        });
        return normalizeRecord(record, modelConfig);
      } catch (error) {
        if (error.code === 'P2025') return null;
        throw error;
      }
    },

    async findOneAndUpdate(filter, update) {
      const where = toWhere(filter);
      const record = await delegate.findFirst({ where });
      if (!record) return null;
      return normalizeRecord(await delegate.update({
        where: { id: record.id },
        data: cleanData(update, config.fields),
      }), modelConfig);
    },

    async updateOne(filter, update, options = {}) {
      const where = toWhere(filter);
      const current = await delegate.findFirst({ where });
      if (current) {
        const data = cleanData(update?.$set || update, config.fields);
        const result = Object.keys(data).length
          ? await delegate.update({ where: { id: current.id }, data })
          : current;
        return { acknowledged: true, matchedCount: 1, modifiedCount: Object.keys(data).length ? 1 : 0, value: normalizeRecord(result, modelConfig) };
      }
      if (!options.upsert) return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
      const equalityFields = Object.fromEntries(Object.entries(filter || {}).filter(([, value]) => value === null || ['string', 'number', 'boolean'].includes(typeof value)));
      const data = { ...cleanData(equalityFields, config.fields), ...cleanData(update?.$setOnInsert, config.fields), ...cleanData(update?.$set, config.fields) };
      const inserted = await delegate.create({ data });
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1, value: normalizeRecord(inserted, modelConfig) };
    },

    async updateMany(filter = {}, update = {}) {
      const result = await delegate.updateMany({
        where: toWhere(filter),
        data: cleanData(update, config.fields),
      });
      return { acknowledged: true, modifiedCount: result.count };
    },

    async findByIdAndDelete(id) {
      try {
        return normalizeRecord(await delegate.delete({ where: { id: Number(id) || id } }), modelConfig);
      } catch (error) {
        if (error.code === 'P2025') return null;
        throw error;
      }
    },

    async deleteOne(filter = {}) {
      const record = await delegate.findFirst({ where: toWhere(filter) });
      if (!record) return { acknowledged: true, deletedCount: 0 };
      await delegate.delete({ where: { id: record.id } });
      return { acknowledged: true, deletedCount: 1 };
    },

    async deleteMany(filter = {}) {
      const result = await delegate.deleteMany({ where: toWhere(filter) });
      return { acknowledged: true, deletedCount: result.count };
    },

    async countDocuments(filter = {}) {
      return delegate.count({ where: toWhere(filter) });
    },

    async bulkWrite(operations = []) {
      let matchedCount = 0;
      let modifiedCount = 0;
      let upsertedCount = 0;
      for (const operation of operations) {
        const spec = operation.updateOne;
        if (!spec) continue;
        const where = toWhere(spec.filter);
        const current = await delegate.findFirst({ where });
        if (current) {
          const updateData = cleanData(spec.update?.$set, config.fields);
          if (Object.keys(updateData).length) {
            await delegate.update({ where: { id: current.id }, data: updateData });
            modifiedCount += 1;
          }
          matchedCount += 1;
        } else if (spec.upsert) {
          const equalityFields = Object.fromEntries(Object.entries(spec.filter || {}).filter(([, value]) => value === null || ['string', 'number', 'boolean'].includes(typeof value)));
          const data = { ...cleanData(equalityFields, config.fields), ...cleanData(spec.update?.$setOnInsert, config.fields), ...cleanData(spec.update?.$set, config.fields) };
          await delegate.create({ data });
          upsertedCount += 1;
        }
      }
      return { acknowledged: true, matchedCount, modifiedCount, upsertedCount };
    },

    async populate(records, { path, select } = {}) {
      const target = config.populateTargets?.[path];
      if (!target) return records;
      const selected = typeof select === 'string' ? select.split(/\s+/).filter(Boolean) : [];
      const targetDelegate = prisma[target.delegate];
      const items = Array.isArray(records) ? records : [records];
      const populated = await Promise.all(items.map(async (record) => {
        const id = record?.[path];
        if (id == null) return record;
        const value = await targetDelegate.findUnique({
          where: { id: Number(id) || id },
          ...(selected.length ? { select: { id: true, ...Object.fromEntries(selected.map((key) => [key, true])) } } : {}),
        });
        return { ...record, [path]: value ? { ...value, _id: value.id } : null };
      }));
      return Array.isArray(records) ? populated : populated[0];
    },
  };

  model.findOneAndDelete = async (filter) => model.deleteOne(filter);
  model.populate = model.populate.bind(model);
  model.count = model.countDocuments;
  model.update = model.updateOne;

  return model;
}

module.exports = { createPrismaModel, translateFilter };
