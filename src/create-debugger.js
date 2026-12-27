import {Errorf, format} from '@e22m4u/js-format';
import {createColorizedDump} from './create-colorized-dump.js';
import {isNonArrayObject, generateRandomHex} from './utils/index.js';

/**
 * Доступные цвета.
 *
 * @type {number[]}
 */
const AVAILABLE_COLORS = [
  20, 21, 26, 27, 32, 33, 38, 39, 40, 41, 42, 43, 44, 45, 56, 57, 62, 63, 68,
  69, 74, 75, 76, 77, 78, 79, 80, 81, 92, 93, 98, 99, 112, 113, 128, 129, 134,
  135, 148, 149, 160, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171,
  172, 173, 178, 179, 184, 185, 196, 197, 198, 199, 200, 201, 202, 203, 204,
  205, 206, 207, 208, 209, 214, 215, 220, 221,
];

/**
 * Стандартное количество пробелов в одном шаге смещения.
 *
 * @type {number}
 */
export const DEFAULT_OFFSET_STEP_SPACES = 2;

/**
 * Подбор цвета для строки.
 *
 * @param {string} input
 * @returns {number}
 */
function pickColorCode(input) {
  if (typeof input !== 'string') {
    throw new Errorf(
      'The parameter "input" of the function pickColorCode ' +
        'must be a String, but %v given.',
      input,
    );
  }
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return AVAILABLE_COLORS[Math.abs(hash) % AVAILABLE_COLORS.length];
}

/**
 * Оборачивает строку в цветовой код. Цвет определяется
 * по содержимому строки.
 *
 * @param {string} input
 * @param {number} color
 * @returns {string}
 */
function wrapStringByColorCode(input, color) {
  if (typeof input !== 'string') {
    throw new Errorf(
      'The parameter "input" of the function wrapStringByColorCode ' +
        'must be a String, but %v given.',
      input,
    );
  }
  if (typeof color !== 'number') {
    throw new Errorf(
      'The parameter "color" of the function wrapStringByColorCode ' +
        'must be a Number, but %v given.',
      color,
    );
  }
  const colorCode = '\u001B[3' + (Number(color) < 8 ? color : '8;5;' + color);
  return `${colorCode};1m${input}\u001B[0m`;
}

/**
 * Проверка соответствия строки указанному шаблону.
 *
 * Примеры:
 * ```ts
 * console.log(matchPattern('app*', 'app:service')); // true
 * console.log(matchPattern('app:*', 'app:service')); // true
 * console.log(matchPattern('other*', 'app:service')); // false
 * console.log(matchPattern('app:service', 'app:service')); // true
 * console.log(matchPattern('app:other', 'app:service')); // false
 * ```
 *
 * @param {string} pattern
 * @param {string} input
 * @returns {boolean}
 */
function matchPattern(pattern, input) {
  if (typeof pattern !== 'string') {
    throw new Errorf(
      'The parameter "pattern" of the function matchPattern ' +
        'must be a String, but %v given.',
      pattern,
    );
  }
  if (typeof input !== 'string') {
    throw new Errorf(
      'The parameter "input" of the function matchPattern ' +
        'must be a String, but %v given.',
      input,
    );
  }
  const regexpStr = pattern.replace(/\*/g, '.*?');
  const regexp = new RegExp('^' + regexpStr + '$');
  return regexp.test(input);
}

/**
 * Получить объект localStorage без вызова ExperimentalWarning в Node.js.
 *
 * @returns {*}
 */
function getLocalStorage() {
  const isNode =
    typeof process !== 'undefined' &&
    Boolean(process.versions && process.versions.node);
  if (isNode && typeof window === 'undefined') {
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    if (
      desc &&
      desc.value &&
      typeof desc.value === 'object' &&
      typeof desc.value.getItem === 'function'
    ) {
      return desc.value;
    }
    return undefined;
  }
  return typeof localStorage !== 'undefined' ? localStorage : undefined;
}

/**
 * Create debugger.
 *
 * @param {string} namespaceOrOptions
 * @param {string[]} namespaceSegments
 * @returns {Function}
 */
export function createDebugger(
  namespaceOrOptions = undefined,
  ...namespaceSegments
) {
  // если первый аргумент не является строкой
  // и объектом, то выбрасывается ошибка
  if (
    namespaceOrOptions &&
    typeof namespaceOrOptions !== 'string' &&
    !isNonArrayObject(namespaceOrOptions)
  ) {
    throw new Errorf(
      'The parameter "namespace" of the function createDebugger ' +
        'must be a String or an Object, but %v given.',
      namespaceOrOptions,
    );
  }
  // формирование состояния отладчика
  // для хранения текущих настроек
  const lStorage = getLocalStorage();
  const withCustomState = isNonArrayObject(namespaceOrOptions);
  const state = withCustomState ? namespaceOrOptions : {};
  state.globalNsSegments = Array.isArray(state.globalNsSegments)
    ? state.globalNsSegments
    : [];
  state.nsSegments = Array.isArray(state.nsSegments) ? state.nsSegments : [];
  state.pattern = typeof state.pattern === 'string' ? state.pattern : '';
  state.hash = typeof state.hash === 'string' ? state.hash : '';
  state.offsetSize =
    typeof state.offsetSize === 'number' ? state.offsetSize : 0;
  state.offsetStep =
    typeof state.offsetStep !== 'string'
      ? ' '.repeat(DEFAULT_OFFSET_STEP_SPACES)
      : state.offsetStep;
  state.delimiter =
    state.delimiter && typeof state.delimiter === 'string'
      ? state.delimiter
      : ':';
  // если первым аргументом не является объект состояния,
  // то дополнительно проверяется наличие сегмента пространства
  // имен в переменной окружения, и сегмент из первого аргумента
  if (!withCustomState) {
    // если переменная окружения DEBUGGER_NAMESPACE содержит
    // пространство имен, то значение переменной добавляется
    // в общий список
    if (
      typeof process !== 'undefined' &&
      process.env &&
      process.env['DEBUGGER_NAMESPACE']
    ) {
      state.globalNsSegments.push(process.env.DEBUGGER_NAMESPACE);
    }
    // так как модуль изоморфный (работает в браузере и на сервере),
    // для браузера предусмотрен ключ "debuggerNamespace" локального
    // хранилища, который используется как переменная DEBUGGER_NAMESPACE
    const lsNamespace = lStorage && lStorage.getItem('debuggerNamespace');
    if (lsNamespace) {
      state.globalNsSegments.push(lsNamespace);
    }
    // если первый аргумент содержит значение,
    // то оно используется как пространство имен
    if (typeof namespaceOrOptions === 'string') {
      state.nsSegments.push(namespaceOrOptions);
    }
  }
  // проверка типа дополнительных сегментов пространства
  // имен, и добавление их в общий набор сегментов
  namespaceSegments.forEach(segment => {
    if (!segment || typeof segment !== 'string') {
      throw new Errorf(
        'Namespace segment must be a non-empty String, but %v given.',
        segment,
      );
    }
    state.nsSegments.push(segment);
  });
  // если переменная окружения DEBUG содержит
  // значение, то оно используется как шаблон
  if (typeof process !== 'undefined' && process.env && process.env['DEBUG']) {
    state.pattern = process.env['DEBUG'];
  }
  // если локальное хранилище браузера содержит
  // значение по ключу "debug", то оно используется
  // как шаблон вывода
  else if (lStorage) {
    const debugPattern = lStorage.getItem('debug');
    if (typeof debugPattern === 'string') {
      state.pattern = debugPattern;
    }
  }
  // формирование функции для проверки
  // активности текущего отладчика
  const isDebuggerEnabled = () => {
    const nsStr = [...state.globalNsSegments, ...state.nsSegments].join(
      state.delimiter,
    );
    const patterns = state.pattern.split(/[\s,]+/).filter(p => p.length > 0);
    if (patterns.length === 0 && state.pattern !== '*') {
      return false;
    }
    for (const singlePattern of patterns) {
      if (matchPattern(singlePattern, nsStr)) {
        return true;
      }
    }
    return false;
  };
  // формирование префикса
  // для сообщений отладки
  const getPrefix = () => {
    let tokens = [];
    [...state.globalNsSegments, ...state.nsSegments, state.hash]
      .filter(Boolean)
      .forEach(token => {
        const extractedTokens = token.split(state.delimiter).filter(Boolean);
        tokens = [...tokens, ...extractedTokens];
      });
    let res = tokens.reduce((acc, token, index) => {
      const isLast = tokens.length - 1 === index;
      const tokenColor = pickColorCode(token);
      acc += wrapStringByColorCode(token, tokenColor);
      if (!isLast) {
        acc += state.delimiter;
      }
      return acc;
    }, '');
    if (state.offsetSize > 0) {
      res += state.offsetStep.repeat(state.offsetSize);
    }
    return res;
  };
  // формирование функции вывода
  // сообщений отладки
  // eslint-disable-next-line jsdoc/require-jsdoc
  function debugFn(messageOrData, ...args) {
    if (!isDebuggerEnabled()) {
      return;
    }
    const prefix = getPrefix();
    const multiString = format(messageOrData, ...args);
    const rows = multiString.split('\n');
    rows.forEach(message => {
      // (!) вывод сообщения отладки
      // для сообщения может быть определен префикс,
      // содержащий пространства имен и хэш операции
      prefix ? console.log(`${prefix} ${message}`) : console.log(message);
    });
  }
  // создание новой функции логирования
  // с дополнительным пространством имен
  debugFn.withNs = function (namespace, ...args) {
    const stateCopy = JSON.parse(JSON.stringify(state));
    [namespace, ...args].forEach(ns => {
      if (!ns || typeof ns !== 'string') {
        throw new Errorf(
          'Debugger namespace must be a non-empty String, but %v given.',
          ns,
        );
      }
      stateCopy.nsSegments.push(ns);
    });
    return createDebugger(stateCopy);
  };
  // создание новой функции логирования
  // со статическим хэшем
  debugFn.withHash = function (hashLength = 4) {
    const stateCopy = JSON.parse(JSON.stringify(state));
    if (!hashLength || typeof hashLength !== 'number' || hashLength < 1) {
      throw new Errorf(
        'Debugger hash must be a positive Number, but %v given.',
        hashLength,
      );
    }
    stateCopy.hash = generateRandomHex(hashLength);
    return createDebugger(stateCopy);
  };
  // создание новой функции логирования
  // со смещением сообщений отладки
  debugFn.withOffset = function (offsetSize) {
    const stateCopy = JSON.parse(JSON.stringify(state));
    if (!offsetSize || typeof offsetSize !== 'number' || offsetSize < 1) {
      throw new Errorf(
        'Debugger offset must be a positive Number, but %v given.',
        offsetSize,
      );
    }
    stateCopy.offsetSize = offsetSize;
    return createDebugger(stateCopy);
  };
  // создание новой функции логирования без глобального пространства
  // имен, полученного из переменной окружения DEBUGGER_NAMESPACE или
  // по ключу "debuggerNamespace" локального хранилища браузера
  debugFn.withoutGlobalNs = function () {
    const stateCopy = JSON.parse(JSON.stringify(state));
    stateCopy.globalNsSegments = [];
    return createDebugger(stateCopy);
  };
  // определение метода inspect, где значение первого аргумента будет
  // использовано для дампа, а если передано два аргумента, то первый
  // будет являться описанием для второго
  debugFn.inspect = function (valueOrDesc, ...args) {
    if (!isDebuggerEnabled()) {
      return;
    }
    const prefix = getPrefix();
    let multiString = '';
    // если первый аргумент является строкой, при условии наличия
    // других аргументов, то первое значение используется
    // как заголовок
    if (typeof valueOrDesc === 'string' && args.length) {
      multiString += `${valueOrDesc}\n`;
      // к дампу добавляется один шаг смещения,
      // чтобы визуально связать дамп с заголовком
      const multilineDump = args.map(v => createColorizedDump(v)).join('\n');
      const dumpRows = multilineDump.split('\n');
      multiString += dumpRows.map(v => `${state.offsetStep}${v}`).join('\n');
    }
    // если первый аргумент не является строкой,
    // то все аргументы будут использованы
    // как значения дампа
    else {
      multiString += [valueOrDesc, ...args]
        .map(v => createColorizedDump(v))
        .join('\n');
    }
    const rows = multiString.split('\n');
    rows.forEach(message => {
      // (!) вывод сообщения отладки
      // для сообщения может быть определен префикс,
      // содержащий пространства имен и хэш операции
      prefix ? console.log(`${prefix} ${message}`) : console.log(message);
    });
  };
  // сохранение состояния в отдельное свойство отладчика
  // позволяет проверить настройки без вызова реализации
  debugFn.state = state;
  return debugFn;
}
