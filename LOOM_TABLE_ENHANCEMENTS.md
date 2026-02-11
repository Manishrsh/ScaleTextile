# Loom Monitoring Table Enhancements

## Summary
The Loom Monitoring table has been completely redesigned to reflect a real textile production control room display with comprehensive production metrics and color-coded status indicators.

## New Features

### 1. **15 Production Columns** (in exact order)
1. **Machine** - Loom identifier (e.g., L-001)
2. **Article** - Article code from associated article
3. **Pick (PPM)** - Picks per minute (computed from timeline data)
4. **Efficiency %** - Production efficiency with color coding
5. **Run Time** - Formatted as "8h 21m" style
6. **Date** - Current date
7. **Shift** - Current shift (A, B, or C)
8. **Total Picks** - Large integer formatted with locales
9. **Fabric Length (m)** - Computed as picks/170 (textile standard)
10. **Total Stops** - Count of all stops with color coding
11. **Warp Stops** - Lines filtering for warp_break reason
12. **Filling Stops** - Lines filtering for filling_break reason
13. **Other Stops** - Other stop reasons
14. **Starts** - Count of transitions from stopped→running
15. **Speed (RPM)** - Revolutions per minute

### 2. **Color Coding**

#### Efficiency Column
- **Green** - Efficiency > 95%
- **Orange** - Efficiency 90-94%
- **Red** - Efficiency < 90%

#### Stops Column
- **Green** - 0-2 stops (low)
- **Orange** - 3-5 stops (medium)
- **Red** - 6+ stops (high)

### 3. **Table Display Features**
- **Sticky Header** - Dark header (slate-900) that stays visible when scrolling
- **Horizontal Scroll** - Enabled for viewing all 15 columns on any screen
- **Row Hover** - Blue highlight on mouse hover for better interactivity
- **Compact Rows** - Dense data view with smaller padding (py-2)
- **Monospace Fonts** - For numeric data (picks, rpm, efficiency)
- **Whitespace-nowrap** - Column headers prevent text wrapping

### 4. **Data Computation**
The component now fetches timeline data for each loom and computes:
- **Run Time** - Counts running entries × 5 minutes per entry
- **Pick Rate** - Total picks ÷ (running entries × 5 minutes)
- **Fabric Length** - Total picks ÷ 170 (textile picks-per-meter standard)
- **Stop Classification** - Groups stops by reason (warp, filling, other)
- **Starts** - Transitions from stopped/waiting → running status
- **Shift** - Extracted from most recent timeline entry

### 5. **Export Functionality**
- **CSV Export** - Includes all 15 columns with proper formatting
- **Headers** - English-language column names for Excel compatibility
- **Date Formats** - Appropriate formatting for each data type

### 6. **Performance Optimizations**
- **Batch Loading** - Stats loaded via useEffect with async/await
- **Stats Caching** - Results stored in loomStats state to prevent re-fetching
- **Error Handling** - Graceful fallback to default stats if fetch fails
- **Loading State** - Displays LoadingSpinner while fetching timeline data

## Technical Details

### State Management
```javascript
const [loomStats, setLoomStats] = useState({});
const [statsLoading, setStatsLoading] = useState(false);
```

### Key Functions

#### calculateLoomStats(timeline, loom)
Computes all production metrics from 24-hour timeline data.

#### getDefaultStats()
Provides fallback values if data is unavailable.

### Data Format Examples
- **Run Time**: `{ hours: 8, minutes: 21 }`
- **Pick Rate**: `125.3` (picks per minute)
- **Fabric Length**: `42.5` (meters)
- **Efficiency**: `92.5` (percent)

## UI/UX Improvements

1. **Industry-Standard Display** - Resembles actual production control room interfaces
2. **Intuitive Color Coding** - Quick visual identification of issues
3. **Responsive Layout** - Works on different screen sizes with horizontal scroll
4. **Data Accessibility** - Large numbers with proper formatting
5. **Professional Styling** - Dark header with clean typography

## Browser Compatibility
- Modern browsers with ES6 support
- Flexbox and Grid support
- CSS sticky positioning

## Future Enhancements
- PDF export with jsPDF integration
- Real-time data updates via WebSocket
- Sorting and filtering on individual columns
- Drag-to-reorder columns
- Export custom column selection
- Historical data trends
