/**
 * Polyfills for older browsers (Chrome 60+, Firefox 60+, Safari 12+, Edge 79+)
 * 
 * 这些 polyfills 会在客户端最先加载，确保旧版浏览器支持现代 JS 特性
 */

// Core-js polyfills for ES6+ features
import 'core-js/stable/array/flat';
import 'core-js/stable/array/flat-map';
import 'core-js/stable/array/includes';
import 'core-js/stable/array/find';
import 'core-js/stable/array/find-index';
import 'core-js/stable/array/from';
import 'core-js/stable/array/at';

// Object methods
import 'core-js/stable/object/assign';
import 'core-js/stable/object/entries';
import 'core-js/stable/object/values';
import 'core-js/stable/object/from-entries';
import 'core-js/stable/object/has-own';

// String methods
import 'core-js/stable/string/includes';
import 'core-js/stable/string/starts-with';
import 'core-js/stable/string/ends-with';
import 'core-js/stable/string/pad-start';
import 'core-js/stable/string/pad-end';
import 'core-js/stable/string/trim-start';
import 'core-js/stable/string/trim-end';
import 'core-js/stable/string/replace-all';
import 'core-js/stable/string/at';

// Promise
import 'core-js/stable/promise';
import 'core-js/stable/promise/finally';
import 'core-js/stable/promise/all-settled';
import 'core-js/stable/promise/any';

// Symbol
import 'core-js/stable/symbol';
import 'core-js/stable/symbol/iterator';
import 'core-js/stable/symbol/async-iterator';

// Map & Set
import 'core-js/stable/map';
import 'core-js/stable/set';
import 'core-js/stable/weak-map';
import 'core-js/stable/weak-set';

// Number
import 'core-js/stable/number/is-nan';
import 'core-js/stable/number/is-finite';
import 'core-js/stable/number/is-integer';
import 'core-js/stable/number/parse-float';
import 'core-js/stable/number/parse-int';

// Math
import 'core-js/stable/math/trunc';
import 'core-js/stable/math/sign';
import 'core-js/stable/math/log2';
import 'core-js/stable/math/log10';

// URL & URLSearchParams
import 'core-js/stable/url';
import 'core-js/stable/url-search-params';

// globalThis
import 'core-js/stable/global-this';

// queueMicrotask
import 'core-js/stable/queue-microtask';

// structuredClone (Chrome 98+)
import 'core-js/stable/structured-clone';

// AggregateError (Chrome 85+)
import 'core-js/stable/aggregate-error';

// Array.prototype.at (Chrome 92+)
// Already imported above

// Object.hasOwn (Chrome 93+)
// Already imported above

// String.prototype.replaceAll (Chrome 85+)
// Already imported above

console.log('[Polyfills] Loaded for legacy browser support');

