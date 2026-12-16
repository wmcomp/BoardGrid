export const defaultSettings = {
  autoPlaceOnDrop: true,
  background: true,
  dragHeading: false,
  resizable: true,
  transform: false,
  virtualize: false,
};

export const additionalOptions = [
  {
    description: 'Если место занято, найти свободное для карточки из каталога.',
    key: 'autoPlaceOnDrop',
    label: 'Авторазмещение при переносе',
  },
  {
    description: 'Показывать ручку в правом нижнем углу карточек.',
    key: 'resizable',
    label: 'Изменение размера',
  },
  {
    description: 'Загружать только видимые строки и несколько соседних.',
    key: 'virtualize',
    label: 'Виртуализация',
  },
  {
    description: 'Размещать карточки с помощью CSS-свойства transform.',
    key: 'transform',
    label: 'Позиционирование через transform',
  },
  {
    description: 'Показать свободные ячейки и промежутки между ними.',
    key: 'background',
    label: 'Фоновая сетка',
  },
  {
    description: 'Начинать перенос после движения более чем на 8 пикселей.',
    key: 'dragHeading',
    label: 'Перенос за заголовок',
  },
] as const;
