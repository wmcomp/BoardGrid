export const editOptions = [
  {
    description: 'Добавлять виджеты нажатием или перетаскиванием.',
    key: 'showCatalog',
    label: 'Каталог над доской',
  },
  {
    description: 'Начинать перенос после движения на 8 пикселей.',
    key: 'dragHeading',
    label: 'Перенос за заголовок',
  },
  {
    description:
      'Искать свободное место при добавлении из каталога или переносе между группами.',
    key: 'autoPlaceOnDrop',
    label: 'Авторазмещение при переносе',
  },
  {
    description:
      'Добавлять строки при перемещении виджета за нижнюю границу группы.',
    key: 'autoGrowGroups',
    label: 'Автоматически увеличивать высоту групп',
  },
  {
    description: 'Показать ручки на виджетах и группах.',
    key: 'resizable',
    label: 'Изменение размера',
  },
  {
    description: 'Увеличивать высоту группы вместе с виджетом.',
    key: 'autoGrowGroupsOnResize',
    label: 'Рост группы при изменении размера',
  },
] as const;

export const displayOptions = [
  {
    description: 'Подсветить свободные ячейки.',
    key: 'background',
    label: 'Фоновая сетка',
  },
  {
    description: 'Использовать оформление демо для рамок и ручек.',
    key: 'styleless',
    label: 'Без встроенных стилей',
  },
  {
    description: 'Использовать CSS-трансформации для карточек.',
    key: 'transform',
    label: 'Позиционирование через transform',
  },
  {
    description: 'Прокручивать доску независимо от страницы.',
    key: 'contained',
    label: 'Прокрутка в блоке',
  },
  {
    description:
      'Показывать переход к группе и число элементов в DOM даже без виртуализации.',
    key: 'showStats',
    label: 'Панель навигации и счётчики',
  },
] as const;
