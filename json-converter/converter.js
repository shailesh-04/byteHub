(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    if (root) root.JsonConverter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    'use strict';

    const DEFAULT_SAMPLE = [
        {
            id: 101,
            name: 'Trail Runner',
            category: 'Footwear',
            price: 129.95,
            cost: 62,
            inventory: 24,
            internal_notes: 'Seasonal launch',
            details: { color: 'Slate', size: '42' },
            variants: [{ sku: 'TR-SLT-42', stock: 12 }, { sku: 'TR-SLT-43', stock: 12 }]
        },
        {
            id: 102,
            name: 'Field Jacket',
            category: 'Outerwear',
            price: 189,
            cost: 91,
            inventory: 8,
            internal_notes: 'Wholesale only',
            details: { color: 'Olive', size: 'M' },
            variants: [{ sku: 'FJ-OLV-M', stock: 8 }]
        }
    ];

    // Keys may contain literal dots (e.g. "Metafield: custom.slider"); they are escaped as "\." inside paths.
    function escapeKey(key) {
        return String(key).replace(/\\/g, '\\\\').replace(/\./g, '\\.');
    }

    function joinPath(path, key) {
        return path ? path + '.' + escapeKey(key) : escapeKey(key);
    }

    function splitPath(path) {
        const parts = [];
        let current = '';
        const text = String(path);
        for (let index = 0; index < text.length; index++) {
            const char = text[index];
            if (char === '\\' && index + 1 < text.length) current += text[++index];
            else if (char === '.') { parts.push(current); current = ''; }
            else current += char;
        }
        parts.push(current);
        return parts;
    }

    function displayPath(path) {
        return path === '$value' ? path : splitPath(path).join('.');
    }

    function getPath(value, path) {
        if (path === '$value') return value;
        if (!path) return value;
        const parts = splitPath(path);
        let current = value;
        for (const part of parts) {
            if (current === null || current === undefined || !Object.prototype.hasOwnProperty.call(Object(current), part)) return undefined;
            current = current[part];
        }
        return current;
    }

    function setPath(target, path, value) {
        const parts = splitPath(path);
        let current = target;
        for (let i = 0; i < parts.length; i++) {
            const key = parts[i];
            const isLast = i === parts.length - 1;
            const nextIsIndex = /^\d+$/.test(parts[i + 1] || '');
            if (Array.isArray(current) && /^\d+$/.test(key)) {
                while (current.length < Number(key)) current.push(null);
            }
            if (isLast) {
                current[key] = value;
            } else {
                if (current[key] === undefined || current[key] === null || typeof current[key] !== 'object') {
                    current[key] = nextIsIndex ? [] : {};
                }
                current = current[key];
            }
        }
    }

    function collectSources(value, path, label, sources, depth) {
        if (depth > 8 || value === null || typeof value !== 'object') return;
        if (Array.isArray(value)) {
            if (path && value.some(item => item !== null && typeof item === 'object' && !Array.isArray(item))) {
                sources.push({ path, label, kind: 'array', priority: /^(data|results|items|products)$/i.test(splitPath(path).pop()) ? 0 : 1 });
            }
            const sample = value.find(item => item && typeof item === 'object');
            if (sample && !Array.isArray(sample)) collectSources(sample, path ? path + '.0' : '0', label + ' item', sources, depth + 1);
            return;
        }
        Object.keys(value).forEach(key => {
            const child = value[key];
            const childPath = joinPath(path, key);
            if (Array.isArray(child)) {
                if (child.some(item => item !== null && typeof item === 'object' && !Array.isArray(item))) {
                    sources.push({ path: childPath, label: displayPath(childPath), kind: 'array', priority: /^(data|results|items|products)$/i.test(key) ? 0 : 1 });
                }
                const sample = child.find(item => item && typeof item === 'object');
                if (sample && !Array.isArray(sample)) collectSources(sample, childPath + '.0', displayPath(childPath) + ' item', sources, depth + 1);
            } else if (child && typeof child === 'object') {
                collectSources(child, childPath, displayPath(childPath), sources, depth + 1);
            }
        });
    }

    function discoverSources(value) {
        if (Array.isArray(value)) return [{ path: '', label: 'Root array', kind: 'array', priority: -1 }];
        const sources = [{ path: '', label: 'Root object', kind: 'object', priority: 2 }];
        collectSources(value, '', '', sources, 0);
        return sources.sort((a, b) => a.priority - b.priority);
    }

    function getSourceRecords(value, sourcePath) {
        const source = sourcePath ? getPath(value, sourcePath) : value;
        if (Array.isArray(source)) return source.slice();
        return source === undefined ? [] : [source];
    }

    function addField(fields, seen, path, value) {
        if (!seen.has(path)) {
            seen.add(path);
            fields.push({ path, label: displayPath(path), type: value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value });
        }
    }

    function visitFields(value, path, fields, seen, depth) {
        if (depth > 12) {
            addField(fields, seen, path, value);
            return;
        }
        if (Array.isArray(value)) {
            // Lists of plain values (tags, variant_ids, option values) stay in one cell.
            if (path && value.every(item => item === null || typeof item !== 'object')) addField(fields, seen, path, value);
            else if (value.length === 0) addField(fields, seen, path, value);
            else value.forEach((item, index) => visitFields(item, path ? path + '.' + index : String(index), fields, seen, depth + 1));
            return;
        }
        if (value && typeof value === 'object') {
            const keys = Object.keys(value);
            if (!keys.length && path) addField(fields, seen, path, value);
            else keys.forEach(key => visitFields(value[key], joinPath(path, key), fields, seen, depth + 1));
            return;
        }
        addField(fields, seen, path || '$value', value);
    }

    // Orders fields so indexed array columns stay together (variants.0.*, variants.1.*, ... variants.4.*)
    // and follow the key order of the source records, instead of the order they were first seen.
    function sortFields(fields) {
        const rank = new Map();
        const template = parts => parts.map(part => /^\d+$/.test(part) ? '#' : part).join('\u0000');
        const split = fields.map(field => splitPath(field.path));
        split.forEach(parts => {
            for (let i = 1; i <= parts.length; i++) {
                const key = template(parts.slice(0, i));
                if (!rank.has(key)) rank.set(key, rank.size);
            }
        });
        const order = fields.map((field, index) => index);
        order.sort((x, y) => {
            const a = split[x], b = split[y];
            for (let i = 0; i < Math.min(a.length, b.length); i++) {
                const aNum = /^\d+$/.test(a[i]), bNum = /^\d+$/.test(b[i]);
                if (aNum && bNum) {
                    if (a[i] !== b[i]) return Number(a[i]) - Number(b[i]);
                    continue;
                }
                const ra = rank.get(template(a.slice(0, i + 1))), rb = rank.get(template(b.slice(0, i + 1)));
                if (ra !== rb) return ra - rb;
            }
            return a.length - b.length || x - y;
        });
        return order.map(index => fields[index]);
    }

    function discoverFields(records) {
        const fields = [];
        const seen = new Set();
        records.forEach(record => visitFields(record, '', fields, seen, 0));
        return sortFields(fields.filter(field => !['object', 'array'].includes(field.type) ||
            !fields.some(candidate => candidate.path !== field.path && candidate.path.startsWith(field.path + '.'))));
    }

    // Arrays of objects directly inside the records (e.g. "variants", "images") that can be expanded into rows.
    function discoverRowArrays(records) {
        const found = [];
        records.slice(0, 200).forEach(record => {
            if (!record || typeof record !== 'object' || Array.isArray(record)) return;
            Object.keys(record).forEach(key => {
                const value = record[key];
                if (Array.isArray(value) && value.some(item => item && typeof item === 'object' && !Array.isArray(item)) &&
                    !found.includes(key)) found.push(key);
            });
        });
        return found;
    }

    // One output row per item of record[key]; the parent's other fields repeat on each row.
    // Fields that link child rows back to their parent (id, handle, product_id, ...) repeat on every row.
    function isLinkKey(key) {
        return /^(id|handle|sku|key|uuid|slug)$/i.test(key) || /(^|[_\s-])id$/i.test(key) || /[a-z]Id$/.test(key);
    }

    function isObjectList(value) {
        return Array.isArray(value) && value.some(item => item && typeof item === 'object' && !Array.isArray(item));
    }

    // Smart layout: every list of objects (variants, images, ...) is stacked down the rows instead of
    // becoming variants.0.*, variants.1.*, images.0.* ... columns. Row i holds item i of each list;
    // a record takes as many rows as its longest list. The first row carries all parent fields, the
    // following rows repeat only the link fields (unless repeatParent is set); missing items stay blank.
    function stackRecords(records, options) {
        const repeatParent = Boolean(options && options.repeatParent);
        const output = [];
        records.forEach(record => {
            if (!record || typeof record !== 'object' || Array.isArray(record)) { output.push(record); return; }
            const listKeys = Object.keys(record).filter(key => isObjectList(record[key]));
            if (!listKeys.length) { output.push(record); return; }
            const count = Math.max(...listKeys.map(key => record[key].length));
            for (let index = 0; index < count; index++) {
                const row = {};
                Object.keys(record).forEach(key => {
                    if (listKeys.includes(key)) {
                        const item = record[key][index];
                        if (item !== undefined && item !== null) row[key] = item;
                    } else if (index === 0 || repeatParent || isLinkKey(key)) {
                        row[key] = record[key];
                    }
                });
                output.push(row);
            }
        });
        return output;
    }

    function expandRecords(records, key, options) {
        if (!key) return records.slice();
        if (key === '*') return stackRecords(records, options);
        const output = [];
        records.forEach(record => {
            const items = record && typeof record === 'object' ? record[key] : undefined;
            if (!Array.isArray(items) || !items.length) { output.push(record); return; }
            items.forEach(item => {
                const row = Object.assign({}, record);
                row[key] = item;
                output.push(row);
            });
        });
        return output;
    }

    function effectiveFields(fields, selectedPaths, mode, order) {
        const selected = new Set(selectedPaths || []);
        const permitted = fields.filter(field => mode === 'exclude' ? !selected.has(field.path) : selected.has(field.path));
        if (!Array.isArray(order) || !order.length) return permitted;
        const rank = new Map(order.map((path, index) => [path, index]));
        return permitted.sort((a, b) => (rank.has(a.path) ? rank.get(a.path) : Number.MAX_SAFE_INTEGER) -
            (rank.has(b.path) ? rank.get(b.path) : Number.MAX_SAFE_INTEGER));
    }

    function uniqueHeaders(fields, aliases) {
        const counts = new Map();
        return fields.map(field => {
            const label = field.label || displayPath(field.path);
            const initial = (aliases && aliases[field.path] || label).trim() || label;
            const count = (counts.get(initial) || 0) + 1;
            counts.set(initial, count);
            return count === 1 ? initial : initial + '_' + count;
        });
    }

    function projectRecord(record, fields, headers, flatten) {
        if (flatten) {
            const row = {};
            fields.forEach((field, index) => { row[headers[index]] = getPath(record, field.path); });
            return row;
        }
        const output = {};
        fields.forEach((field, index) => {
            if (field.path === '$value') return;
            const value = getPath(record, field.path);
            if (value === undefined) return;
            const alias = headers[index] !== (field.label || displayPath(field.path));
            setPath(output, alias ? headers[index] : field.path, value);
        });
        return fields.some(field => field.path === '$value') ? getPath(record, '$value') : output;
    }

    function buildRows(records, fields, options) {
        const settings = options || {};
        const columns = uniqueHeaders(fields, settings.aliases);
        const rows = records.map(record => projectRecord(record, fields, columns, settings.flatten !== false));
        return { columns, rows };
    }

    function isEmpty(value) {
        return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
    }

    function compareCondition(record, condition) {
        const value = getPath(record, condition.field);
        const expected = condition.value == null ? '' : String(condition.value);
        switch (condition.operator) {
            case 'contains': return value !== undefined && value !== null && String(value).toLowerCase().includes(expected.toLowerCase());
            case 'equals': return value !== undefined && value !== null && String(value).toLowerCase() === expected.toLowerCase();
            case 'starts': return value !== undefined && value !== null && String(value).toLowerCase().startsWith(expected.toLowerCase());
            case 'ends': return value !== undefined && value !== null && String(value).toLowerCase().endsWith(expected.toLowerCase());
            case 'number-equals': return value !== undefined && value !== null && Number.isFinite(Number(value)) && Number(value) === Number(condition.value);
            case 'greater': return value !== undefined && value !== null && Number.isFinite(Number(value)) && Number(value) > Number(condition.value);
            case 'less': return value !== undefined && value !== null && Number.isFinite(Number(value)) && Number(value) < Number(condition.value);
            case 'range': return value !== undefined && value !== null && Number.isFinite(Number(value)) &&
                Number(value) >= Number(condition.min) && Number(value) <= Number(condition.max);
            case 'before': {
                const actual = Date.parse(value);
                const expectedDate = Date.parse(condition.value);
                return Number.isFinite(actual) && Number.isFinite(expectedDate) && actual < expectedDate;
            }
            case 'after': {
                const actual = Date.parse(value);
                const expectedDate = Date.parse(condition.value);
                return Number.isFinite(actual) && Number.isFinite(expectedDate) && actual > expectedDate;
            }
            case 'empty': return isEmpty(value);
            case 'not-empty': return !isEmpty(value);
            case 'null': return value === null || value === undefined;
            case 'not-null': return value !== null && value !== undefined;
            default: return true;
        }
    }

    function conditionReady(condition) {
        if (!condition.field || !condition.operator) return false;
        if (['empty', 'not-empty', 'null', 'not-null'].includes(condition.operator)) return true;
        if (condition.operator === 'range') return condition.min !== '' && condition.min !== undefined && condition.max !== '' && condition.max !== undefined;
        return condition.value !== '' && condition.value !== undefined && condition.value !== null;
    }

    function filterRecords(records, conditions, join, excludeMatches) {
        const active = (conditions || []).filter(conditionReady);
        if (!active.length) return records.slice();
        return records.filter(record => {
            const results = active.map(condition => compareCondition(record, condition));
            const matches = join === 'or' ? results.some(Boolean) : results.every(Boolean);
            return excludeMatches ? !matches : matches;
        });
    }

    function isPlainList(value) {
        return Array.isArray(value) && value.every(item => item === null || typeof item !== 'object');
    }

    function cellValue(value, emptyValue) {
        if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return emptyValue == null ? '' : String(emptyValue);
        if (isPlainList(value)) return value.filter(item => item !== null).join(', ');
        if (typeof value === 'object') return JSON.stringify(value);
        return String(value);
    }

    function csvEscape(value, delimiter, options) {
        let text = cellValue(value, options.emptyValue);
        if (options.protectFormulas && typeof value === 'string' && /^[\s]*[=+\-@\t\r]/.test(value)) text = "'" + text;
        // Excel re-parses CSV numbers (9049389793517 -> 9.04939E+12, 00123 -> 123); ="..." keeps the exact text.
        else if (options.numbersAsText && /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(text)) text = '="' + text + '"';
        if (text.includes('"') || text.includes(delimiter) || /[\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';
        return text;
    }

    function toCSV(rows, columns, options) {
        const settings = Object.assign({ delimiter: ',', bom: false, emptyValue: '', protectFormulas: false, numbersAsText: false }, options || {});
        const output = [columns.map(column => csvEscape(column, settings.delimiter, Object.assign({}, settings, { numbersAsText: false }))).join(settings.delimiter)];
        rows.forEach(row => output.push(columns.map(column => csvEscape(row && row[column], settings.delimiter, settings)).join(settings.delimiter)));
        return (settings.bom ? '\uFEFF' : '') + output.join('\r\n');
    }

    function xmlEscape(value) {
        return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
    }

    function validXmlName(name) {
        return /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(name);
    }

    function safeXmlName(name) {
        let safe = String(name || 'field').replace(/[^A-Za-z0-9_.-]/g, '_');
        if (!/^[A-Za-z_]/.test(safe)) safe = '_' + safe;
        return safe || 'field';
    }

    function xmlNode(name, value, depth, pretty) {
        const tag = safeXmlName(name);
        const indent = pretty ? '  '.repeat(depth) : '';
        const newline = pretty ? '\n' : '';
        if (value === null || value === undefined) return indent + '<' + tag + '></' + tag + '>';
        if (Array.isArray(value)) {
            const children = value.map(item => xmlNode('item', item, depth + 1, pretty)).join(newline);
            return indent + '<' + tag + '>' + (children ? newline + children + newline + indent : '') + '</' + tag + '>';
        }
        if (typeof value === 'object') {
            const children = Object.keys(value).map(key => xmlNode(key, value[key], depth + 1, pretty)).join(newline);
            return indent + '<' + tag + '>' + (children ? newline + children + newline + indent : '') + '</' + tag + '>';
        }
        return indent + '<' + tag + '>' + xmlEscape(value) + '</' + tag + '>';
    }

    function toXML(records, options) {
        const settings = Object.assign({ root: 'records', item: 'record', declaration: true, pretty: true }, options || {});
        if (!validXmlName(settings.root)) throw new Error('Root element must be a valid XML name (letters, digits, _, . or -; it cannot start with a digit).');
        if (!validXmlName(settings.item)) throw new Error('Item element must be a valid XML name (letters, digits, _, . or -; it cannot start with a digit).');
        const newline = settings.pretty ? '\n' : '';
        const indent = settings.pretty ? '  ' : '';
        const items = records.map(record => xmlNode(settings.item, record, 1, settings.pretty)).join(newline);
        const body = '<' + settings.root + '>' + (items ? newline + items + newline : '') + '</' + settings.root + '>';
        return (settings.declaration ? '<?xml version="1.0" encoding="UTF-8"?>' + newline : '') + body;
    }

    function sheetCell(value, emptyValue) {
        // Every value is written as text so Excel shows it exactly as in the JSON (no 9.04939E+12 for long IDs).
        if (value === null || value === undefined || value === '' || (Array.isArray(value) && !value.length)) return emptyValue ? String(emptyValue) : null;
        const text = isPlainList(value) ? value.filter(item => item !== null).join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value);
        return text.length > 32767 ? text.slice(0, 32767) : text;
    }

    function toSheetRows(records, options) {
        const settings = options || {};
        const built = buildRows(records, settings.fields || [], { aliases: settings.aliases, flatten: true });
        const emptyValue = settings.csv && settings.csv.emptyValue;
        return [built.columns.slice()].concat(built.rows.map(row => built.columns.map(column => sheetCell(row && row[column], emptyValue))));
    }

    function serialize(records, format, options) {
        const settings = options || {};
        const built = buildRows(records, settings.fields || [], { aliases: settings.aliases, flatten: settings.flatten });
        if (format === 'json') {
            const output = settings.flatten === false
                ? records.map(record => projectRecord(record, settings.fields || [], built.columns, false))
                : built.rows;
            return JSON.stringify(output, null, settings.minified ? 0 : 2);
        }
        if (format === 'xlsx') return toCSV(built.rows, built.columns, Object.assign({}, settings.csv, { delimiter: '	', bom: false, protectFormulas: false, numbersAsText: false }));
        if (format === 'xml') return toXML(built.rows, settings.xml);
        if (format === 'tsv') return toCSV(built.rows, built.columns, Object.assign({}, settings.csv, { delimiter: '\t' }));
        if (format === 'excel-csv') return toCSV(built.rows, built.columns, Object.assign({}, settings.csv, { bom: true }));
        if (format === 'csv') return toCSV(built.rows, built.columns, settings.csv);
        throw new Error('Unsupported output format: ' + format);
    }

    function parseErrorDetails(text, error) {
        const message = String(error && error.message || 'Invalid JSON');
        if (/\bline\s+\d+,?\s*column\s+\d+/i.test(message)) return message;
        const match = message.match(/(?:position|at position)\s+(\d+)/i);
        let position = match ? Number(match[1]) : -1;
        if (position < 0 && /unexpected end/i.test(message)) position = text.length;
        if (position < 0) {
            const token = message.match(/Unexpected token ['"](.+?)['"]/i);
            if (token && token[1]) position = text.lastIndexOf(token[1]);
        }
        if (position < 0) return message;
        const prefix = text.slice(0, position);
        return message + ' (line ' + ((prefix.match(/\n/g) || []).length + 1) + ', column ' + (position - prefix.lastIndexOf('\n')) + ')';
    }

    function parseJSON(text) {
        try {
            return JSON.parse(text);
        } catch (error) {
            error.message = parseErrorDetails(text, error);
            throw error;
        }
    }

    function downloadDetails(text, format, fileName, encoding) {
        const extensions = { csv: 'csv', 'excel-csv': 'csv', tsv: 'tsv', xml: 'xml', json: 'json', xlsx: 'xlsx' };
        const selectedEncoding = ['utf-8', 'utf-16le'].includes(encoding) ? encoding : 'utf-8';
        const mimeTypes = { csv: 'text/csv;charset=' + selectedEncoding, 'excel-csv': 'text/csv;charset=' + selectedEncoding, tsv: 'text/tab-separated-values;charset=' + selectedEncoding, xml: 'application/xml;charset=utf-8', json: 'application/json;charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
        const extension = extensions[format];
        if (!extension) throw new Error('Unsupported output format: ' + format);
        const baseName = String(fileName || 'converted-data').trim().replace(/[<>:"/\\|?*\u0000-\u001F]/g, '-').replace(/\.+$/g, '') || 'converted-data';
        return { text, mimeType: mimeTypes[format], fileName: baseName.replace(/\.(csv|tsv|xml|json|xlsx)$/i, '') + '.' + extension, encoding: format === 'csv' || format === 'excel-csv' || format === 'tsv' ? selectedEncoding : 'utf-8' };
    }

    function encodeText(text, encoding) {
        if (encoding !== 'utf-16le') return new TextEncoder().encode(text);
        const bytes = new Uint8Array(2 + text.length * 2);
        bytes[0] = 0xFF;
        bytes[1] = 0xFE;
        for (let index = 0; index < text.length; index++) {
            const codeUnit = text.charCodeAt(index);
            bytes[2 + index * 2] = codeUnit & 0xFF;
            bytes[3 + index * 2] = codeUnit >> 8;
        }
        return bytes;
    }

    return {
        DEFAULT_SAMPLE,
        getPath,
        splitPath,
        displayPath,
        setPath,
        discoverSources,
        getSourceRecords,
        discoverFields,
        discoverRowArrays,
        expandRecords,
        stackRecords,
        effectiveFields,
        uniqueHeaders,
        buildRows,
        compareCondition,
        conditionReady,
        filterRecords,
        toCSV,
        toXML,
        toSheetRows,
        validXmlName,
        serialize,
        parseJSON,
        parseErrorDetails,
        downloadDetails,
        encodeText
    };
});
