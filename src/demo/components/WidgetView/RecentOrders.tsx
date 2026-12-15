import { latestOrderId, orders } from '../../model/sales';
import { amount } from './format';

export function RecentOrders() {
  return (
    <div className="order-table">
      <table>
        <thead>
          <tr>
            <th>Заказ</th>
            <th>Покупатель</th>
            <th>Сумма</th>
            <th>Статус</th>
          </tr>
        </thead>
        <tbody>
          {orders.map(([name, total, status], index) => (
            <tr key={name}>
              <td>#{latestOrderId - index}</td>
              <td>{name}</td>
              <td>{amount(total)}</td>
              <td>
                <span className="status" data-status={status}>
                  {status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
