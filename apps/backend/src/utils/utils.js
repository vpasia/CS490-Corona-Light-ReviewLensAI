export function isValidDocumentId(value) {
    return (
        typeof value === 'string' &&
        !!value.trim() &&
        Buffer.byteLength(value, 'utf8') <= 1500 &&
        !value.includes('/') &&
        value !== '.' &&
        value !== '..' &&
        !/^__.*__$/.test(value)
    );
}

export function createErrorPayload(code, message, details = []) {
    return { error: { code: code, message: message, details: details } };
}
