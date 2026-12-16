import {
  type Dashboard,
  example,
  groupWidgets,
} from '../src/demo/model/dashboard';

export const groupedExample: Dashboard = {
  ...example,
  items: groupWidgets(example.items, example.grid),
};
