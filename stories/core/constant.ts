import { placeCard } from './examples/coordinates';
import coordinatesCode from './examples/coordinates.ts?raw';
import { resizeChart } from './examples/resize';
import resizeCode from './examples/resize.ts?raw';
import { transferOrders } from './examples/transfer';
import transferCode from './examples/transfer.ts?raw';
import { moveVideo } from './examples/video';
import videoCode from './examples/video.ts?raw';
import { wrapCards } from './examples/wrap';
import wrapCode from './examples/wrap.ts?raw';

export const examples = {
  coordinates: {
    calculate(w: number) {
      const { candidate, collisions, items, rect } = placeCard(w);
      return {
        cols: 4,
        items: [...items, { ...candidate, i: 'b' }],
        result: `b (${candidate.x}, ${candidate.y}) → (${rect.left}, ${rect.top}) px · Пересечений — ${collisions.length}`,
      };
    },
    code: coordinatesCode,
    hint: 'Выберите ширину карточки b. На доске шириной 480 px расчёт находит свободное место, переводит координаты в пиксели и проверяет пересечения после обратного преобразования.',
    initial: 2,
    label: 'Ширина карточки b',
    max: 4,
    min: 1,
    rows: 2,
    step: 1,
  },
  resize: {
    calculate(dx: number) {
      const items = resizeChart(dx);
      const [chart] = items;
      return {
        cols: 12,
        items,
        result: `Размер графика — ${chart.w} × ${chart.h}`,
      };
    },
    code: resizeCode,
    hint: 'Сместите правый край графика. Ширина меняется с шагом в две колонки, а пропорция 2∶1 в ячейках сохраняется.',
    initial: 2,
    label: 'Смещение правого края',
    max: 8,
    min: -2,
    rows: 6,
    step: 1,
  },
  transfer: {
    calculate(step: number) {
      const items = transferOrders(step);
      const group = items.find((item) => item.children?.length);
      const result = group
        ? `Заказы в группе «${group.title}»`
        : 'Заказы на доске';
      return { cols: 12, items, result };
    },
    code: transferCode,
    hint: 'Пройдите три этапа переноса заказов. Сначала в группу «Продажи», затем в «Финансы» и обратно на доску.',
    initial: 0,
    label: 'Этап переноса',
    max: 3,
    min: 0,
    rows: 6,
    step: 1,
  },
  video: {
    calculate(width: number) {
      const items = moveVideo(width);
      const [video] = items;
      return {
        cols: 6,
        items,
        result: `Видео — ${video.w} × ${video.h} ячеек в позиции (${video.x}, ${video.y})`,
      };
    },
    code: videoCode,
    hint: 'Меняйте ширину доски в расчёте. Высота видео 16∶9 округляется до целых строк, а ограничение позиции оставляет первую строку свободной.',
    initial: 740,
    label: 'Ширина доски, px',
    max: 1040,
    min: 440,
    rows: 9,
    step: 60,
  },
  wrap: {
    calculate(cols: number) {
      const items = wrapCards(cols);
      const result = items
        .map(({ i, x, y }) => `${i} (${x}, ${y})`)
        .join(' · ');
      return { cols, items, result };
    },
    code: wrapCode,
    hint: 'Сузьте сетку. Если карточка не помещается в строке, новая строка начинается под самой высокой карточкой предыдущей.',
    initial: 4,
    label: 'Количество колонок',
    max: 6,
    min: 3,
    rows: 3,
    step: 1,
  },
};
