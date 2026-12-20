// Chart.js with only the parts the price chart uses (chart.js/auto registers every chart type, scale
// and plugin). Registered: the line chart with its line and point elements, the category (x) and
// linear (y) scales, the area fill, the tooltip and the legend (hidden by the chart's options). Title
// and subtitle are off unless configured, decimation is off by default and the colors plugin only
// colours datasets without colours of their own, so leaving them out changes nothing.
import { CategoryScale, Chart, Filler, Legend, LineController, LineElement, LinearScale, PointElement, Tooltip } from 'chart.js';

Chart.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Filler, Tooltip, Legend);

export default Chart;
