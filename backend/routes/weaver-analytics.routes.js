const express = require('express');
const router = express.Router();
const Loom = require('../models/Loom.model');
const LoomLog = require('../models/LoomLog.model');
const { authenticateUser } = require('../middleware/auth.middleware');

router.use(authenticateUser);

const getFactoryId = (user) => user?.factory_id?.id ?? user?.factory_id?._id ?? user?.factory_id ?? null;

// GET /api/analytics/weaver-performance
router.get('/weaver-performance', async (req, res) => {
  try {
    const { date, shift, weaverId: requestedWeaverId } = req.query;
    const factoryId = getFactoryId(req.user);
    const weaverId = Number(requestedWeaverId);
    const shiftStart = new Date(date);
    if (!date || !['A', 'B', 'C'].includes(shift) || !Number.isInteger(weaverId) || weaverId < 1 || Number.isNaN(shiftStart.getTime())) {
      return res.status(400).json({ error: 'Valid date, shift, and weaverId are required' });
    }
    if (factoryId == null) return res.status(403).json({ error: 'Factory scope is required to view analytics' });

    let startHour = 6;
    if (shift === 'B') startHour = 14;
    if (shift === 'C') startHour = 22;

    shiftStart.setHours(startHour, 0, 0, 0);
    
    const shiftEnd = new Date(shiftStart);
    shiftEnd.setHours(shiftStart.getHours() + 8);

    // 2. Find Looms currently assigned to this Weaver
    const looms = await Loom.find({ factory_id: factoryId, assigned_weaver_id: weaverId }).select('_id');
    const loomIds = looms.map(l => l._id);

    if (loomIds.length === 0) {
      // Return empty intervals if no looms assigned
      return res.json({ data: generateEmptyIntervals(shiftStart) });
    }

    // 3. Aggregate LoomLogs
    const aggregation = [
      {
        $match: {
          factory_id: factoryId,
          loom_id: { $in: loomIds },
          timestamp: { $gte: shiftStart, $lt: shiftEnd }
        }
      },
      {
        $addFields: {
          // Calculate hours elapsed since shift start
          hoursSinceStart: {
            $floor: {
              $divide: [{ $subtract: ["$timestamp", shiftStart] }, 1000 * 60 * 60]
            }
          }
        }
      },
      {
        $addFields: {
          // Bucket into 2-hour intervals (0, 1, 2, 3)
          intervalIndex: { $floor: { $divide: ["$hoursSinceStart", 2] } }
        }
      },
      {
        $group: {
          _id: "$intervalIndex",
          avgEfficiency: { $avg: "$efficiency" },
          totalProduction: { $sum: "$picks" }, // Summing picks produced in each log interval
          totalStops: { 
            $sum: { 
              $cond: [{ $eq: ["$status", "stopped"] }, 1, 0] 
            } 
          }
        }
      },
      { $sort: { _id: 1 } }
    ];

    const results = await LoomLog.aggregate(aggregation);

    // 4. Format Response (Merge with time slots)
    const responseData = generateEmptyIntervals(shiftStart).map((interval, index) => {
      const match = results.find(r => r._id === index);
      if (match) {
        return {
          ...interval,
          efficiency: Math.round(match.avgEfficiency || 0),
          production: match.totalProduction || 0,
          stops: match.totalStops || 0
        };
      }
      return interval;
    });

    res.json({ data: responseData });

  } catch (error) {
    console.error('Weaver analytics error:', error);
    res.status(500).json({ error: 'Failed to fetch weaver analytics' });
  }
});

function generateEmptyIntervals(shiftStart) {
  const intervals = [];
  for (let i = 0; i < 4; i++) {
    const start = new Date(shiftStart);
    start.setHours(shiftStart.getHours() + (i * 2));
    const end = new Date(start);
    end.setHours(start.getHours() + 2);

    const startStr = start.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    const endStr = end.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    
    intervals.push({
      interval: `${startStr}-${endStr}`,
      efficiency: 0,
      production: 0,
      stops: 0
    });
  }
  return intervals;
}

module.exports = router;
