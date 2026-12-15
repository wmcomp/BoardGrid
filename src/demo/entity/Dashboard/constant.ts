export const compactQuery = '(max-width: 980px)';
export const compactGap = 12;
export const desktopGap = 18;
export const rowHeight = 67;

export const gridOptions = [
  {
    description:
      'Виджеты и группы поднимаются на свободное место. Закреплённые остаются на месте.',
    key: 'verticalCompact',
    label: 'Вертикальное схлопывание',
  },
  {
    description:
      'Если при перетаскивании в группу или из неё место занято, сетка подберёт свободное.',
    key: 'autoPlaceOnDrop',
    label: 'Авторазмещение при переносе',
  },
  {
    description:
      'Показывать ручки в правом нижнем углу виджетов и групп. Автоподгонка при переносе работает и без ручек.',
    key: 'resizable',
    label: 'Изменение размера',
  },
] as const;
