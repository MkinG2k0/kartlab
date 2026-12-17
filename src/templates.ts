import { base, empty, uid, type Coord, type Project } from './model'

// Parametric examples, independent of the original SolidCraft assembly.
function frame(style: number): Project {
  const p = empty(['Arachnid 01', 'Sprint Kart', 'Cross Buggy'][style])
  const round = style !== 0,
    color = ['#ffba13', '#529ffe', '#f24f39'][style]
  let group = ''
  function section(name: string) {
    group = uid()
    p.groups[group] = name
  }
  function add(name: string, pts: Coord[], size = 30) {
    p.parts.push({
      ...base,
      group,
      id: uid(),
      color,
      name: name + ' ' + String(p.parts.length + 1).padStart(2, '0'),
      round,
      w: size,
      h: size,
      pts,
    })
  }
  function chain(name: string, ...pts: Coord[]) {
    for (let i = 1; i < pts.length; i++) add(name, [pts[i - 1], pts[i]])
  }
  function cross(x: number, y: number, z = 0) {
    add('Поперечина', [
      [x, -y, z],
      [x, y, z],
    ])
  }
  const sides = [-1, 1]
  section('Основание')
  if (style === 1) {
    for (const s of sides) {
      chain(
        'Лонжерон',
        [-850, s * 300, 0],
        [-460, s * 300, 0],
        [-240, s * 240, 0],
        [650, s * 240, 0],
        [780, s * 300, 0],
      )
      add('Скругление', [
        [-850, s * 300, 0],
        [-970, s * 300, 0],
        [-980, s * 270, 0],
        [-980, s * 160, 0],
      ])
      chain('Кронштейн', [-740, s * 300, 0], [-740, s * 440, 0], [-610, s * 440, 0], [-610, s * 300, 0])
    }
    cross(-980, 160)
    cross(-770, 300)
    cross(-390, 280)
    cross(180, 240)
    cross(650, 240)
    cross(780, 300)
    section('Боковая защита')
    for (const s of sides) {
      for (const z of [30, 145]) {
        add('Боковая дуга', [
          [-390, s * 280, 0],
          [-390, s * 470, z],
          [-360, s * 505, z],
          [-220, s * 505, z],
        ])
        chain('Порог', [-220, s * 505, z], [270, s * 505, z])
        add('Боковая дуга', [
          [270, s * 505, z],
          [420, s * 505, z],
          [440, s * 480, z],
          [440, s * 240, 0],
        ])
      }
      for (const x of [-210, 260]) chain('Стойка', [x, s * 505, 30], [x, s * 505, 145])
    }
    section('Рулевая стойка')
    for (const s of sides) {
      chain('Стойка', [-390, s * 215, 0], [-190, s * 110, 320])
      add('Угол', [
        [-190, s * 110, 320],
        [-170, s * 100, 350],
        [-170, s * 80, 355],
        [-170, 0, 355],
      ])
      chain('Укосина', [-770, s * 100, 0], [-190, s * 110, 320])
      chain('Опора сиденья', [180, s * 165, 0], [355, s * 175, 270], [550, s * 240, 0])
    }
    section('Бамперы')
    for (const s of sides) {
      chain('Упор', [-780, s * 260, 0], [-905, s * 260, 150])
      add('Угол', [
        [-905, s * 260, 150],
        [-950, s * 260, 200],
        [-950, s * 230, 200],
        [-950, s * 145, 200],
      ])
      chain(
        'Задняя дуга',
        [650, s * 240, 0],
        [820, s * 440, 135],
        [880, s * 440, 135],
        [880, s * 300, 0],
        [780, s * 300, 0],
      )
    }
    cross(-950, 145, 200)
    cross(880, 440, 135)
    cross(880, 300)
  } else {
    const rear: Coord = [440, 0, 0]
    for (const s of sides) {
      chain(
        'Лонжерон',
        [-990, s * 135, 0],
        [-650, s * 135, 0],
        [-80, s * 330, 0],
        [270, s * 330, 0],
        [440, s * 220, 0],
        [900, s * 220, 0],
      )
      chain('Салазки', [-80, s * 160, 0], [440, s * 160, 0])
      chain('Усилитель', [-650, s * 135, 0], [-80, s * 40, 0])
      chain('Корма', [440, s * 220, 0], [650, s * 335, 0], [900, s * 335, 0], [900, s * 220, 0])
    }
    cross(-990, 135)
    cross(-650, 135)
    cross(-375, 229)
    cross(-80, 330)
    cross(rear[0], 220)
    cross(900, 220)
    section('Носовая часть')
    for (const s of sides) {
      chain('Стойка', [-990, s * 135, 0], [-990, s * 135, 105], [-800, s * 165, 295], [-650, s * 135, 0])
      chain('Борт', [-800, s * 165, 295], [-305, s * 270, 145], [-80, s * 330, 155], [-80, s * 330, 0])
      chain('Стойка', [-305, s * 270, 145], [-375, s * 229, 0])
      chain('Усилитель', [-990, s * 135, 105], [-650, s * 135, 0])
    }
    cross(-990, 135, 105)
    cross(-800, 165, 295)
    cross(-305, 270, 145)
    section('Каркас')
    for (const s of sides) {
      chain('Распорка', [-80, s * 330, 155], [455, s * 305, 440], [270, s * 330, 0])
      chain('Укосина', [455, s * 305, 440], [440, s * 220, 0])
      chain('Задняя опора', [455, s * 305, 440], [900, s * 335, 0])
      if (!style) {
        chain('Дуга', [455, s * 305, 440], [485, s * 155, 550], [525, s * 155, 720], [540, s * 95, 800])
        chain('Раскос', [485, s * 155, 550], [-305, s * 270, 145])
      } else {
        chain(
          'Дуга',
          [455, s * 305, 440],
          [510, s * 320, 735],
          [400, s * 280, 920],
          [-125, s * 280, 920],
          [-520, s * 230, 360],
          [-800, s * 165, 295],
        )
        chain('Стойка', [-520, s * 230, 360], [-305, s * 270, 145])
        chain('Укосина', [510, s * 320, 735], [900, s * 335, 0])
        chain('Защита', [-305, s * 270, 145], [270, s * 330, 0])
        chain('Порог', [-80, s * 330, 0], [455, s * 305, 440])
        chain('Крыша', [400, s * 280, 920], [-125, 0, 920])
      }
    }
    cross(455, 305, 440)
    if (style) {
      cross(400, 280, 920)
      cross(-125, 280, 920)
      cross(-520, 230, 360)
      cross(510, 320, 735)
    } else {
      cross(540, 95, 800)
      cross(485, 155, 550)
    }
  }
  return p
}
export const templates = [0, 1, 2].map(frame)
