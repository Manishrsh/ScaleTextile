const express = require('express');
const router = express.Router();
const Loom = require('../models/Loom.model');
const LoomLog = require('../models/LoomLog.model');
const { authenticateUser } = require('../middleware/auth.middleware');

router.use(authenticateUser);

// GET /api/analytics/weaver-performance
router.get('/weaver-performance', async (req, res) => {
  try {
    const { date, shift, weaverId } = req.query;

    if (!date || !shift || !weaverId) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }

    // 1. Determine Shift Start and End Times
    const shiftStart = new Date(date);
    let startHour = 6; // Default Shift A (06:00)

    if (shift === 'B') startHour = 14; // Shift B (14:00)
    if (shift === 'C') startHour = 22; // Shift C (22:00)

    shiftStart.setHours(startHour, 0, 0, 0);
    
    const shiftEnd = new Date(shiftStart);
    shiftEnd.setHours(shiftStart.getHours() + 8);

    // 2. Find Looms currently assigned to this Weaver
    const looms = await Loom.find({ assigned_weaver_id: weaverId }).select('_id');
    const loomIds = looms.map(l => l._id);

    if (loomIds.length === 0) {
      // Return empty intervals if no looms assigned
      return res.json({ data: generateEmptyIntervals(shiftStart) });
    }

    // 3. Aggregate LoomLogs
    const aggregation = [
      {
        $match: {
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