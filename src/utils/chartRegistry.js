import LineChart from "../components/charts/LineChart";
import YearComparisonChart from "../components/charts/YearComparisonChart";
import SmallMultipleLineChart from "../components/charts/SmallMultipleLineChart";

const chartRegistry = {
  lineChart: LineChart,
  yearComparisonChart: YearComparisonChart,
  smallMultipleLineChart: SmallMultipleLineChart,
};

export default chartRegistry;
