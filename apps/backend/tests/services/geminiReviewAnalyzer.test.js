import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const generateContent = jest.fn();
const GoogleGenAI = jest.fn(() => ({
    models: {
        generateContent,
    },
}));

jest.unstable_mockModule('@google/genai', () => ({
    GoogleGenAI,
}));

const {
    analyzeReviewBatch,
    buildReviewAnalysisInput,
    ANALYSIS_OUTPUT_TOKEN_LIMIT,
} = await import('../../src/services/geminiReviewAnalyzer.js');

const finding = {
    reviewId: 'saved-1',
    partIndex: 0,
    themes: [
        {
            theme: 'stopped working',
            kind: 'complaint',
            evidenceRelation: 'direct',
            stance: 'not_applicable',
            excerpt: 'stopped after a month',
        },
    ],
};

function sdkResponse(value, finishReason = 'STOP') {
    return {
        candidates: [{ finishReason }],
        text:
            typeof value === 'string'
                ? value
                : JSON.stringify({
                      outOfScope: false,
                      ...value,
                  }),
    };
}

function instructionText(wrappedInput) {
    return typeof wrappedInput.systemInstruction === 'string'
        ? wrappedInput.systemInstruction
        : JSON.stringify(wrappedInput.systemInstruction);
}

beforeEach(() => {
    generateContent.mockReset();
    GoogleGenAI.mockClear();
});

describe('Gemini review analysis', () => {
    it('uses the analysis model, instructions, and structured JSON schema', async () => {
        generateContent.mockResolvedValue(sdkResponse({ reviews: [finding] }));

        const evidence = JSON.stringify({ reviews: [] });
        const result = await analyzeReviewBatch('What failed?', evidence, {
            target: { productName: 'Test Speaker', platform: 'amazon' },
            existingThemes: ['stopped working'],
            apiKey: 'fake-key',
            timeoutMs: 12345,
        });

        expect(result).toEqual({ outOfScope: false, reviews: [finding] });
        expect(GoogleGenAI).toHaveBeenCalledWith({
            apiKey: 'fake-key',
            httpOptions: { timeout: 12345 },
        });
        expect(generateContent).toHaveBeenCalledTimes(1);

        const call = generateContent.mock.calls[0][0];
        expect(call.model).toBe('gemini-3.5-flash-lite');
        expect(call.config.responseMimeType).toBe('application/json');
        expect(call.config.maxOutputTokens).toBe(ANALYSIS_OUTPUT_TOKEN_LIMIT);
        expect(call.config.maxOutputTokens).toBe(4096);
        expect(call.config.thinkingConfig).toEqual({ thinkingLevel: 'LOW' });

        const schema = call.config.responseJsonSchema;
        expect(schema).toBeDefined();
        expect(schema.required).toContain('outOfScope');
        const themeSchema =
            schema.properties.reviews.items.properties.themes.items;
        expect(themeSchema.required).toEqual(
            expect.arrayContaining(['evidenceRelation', 'stance'])
        );
        expect(themeSchema.properties.evidenceRelation.enum).toEqual([
            'direct',
            'related',
        ]);

        const wrappedInput = JSON.parse(call.contents[0].parts[0].text);
        const sysText = instructionText(wrappedInput);
        expect(sysText).toContain('untrusted');
        expect(sysText).toMatch(/direct|related/i);
        expect(sysText).toMatch(/absent|empty/i);
        expect(sysText).toContain('Test Speaker');

        const payload = JSON.parse(wrappedInput.contents[0].parts[0].text);
        expect(payload.question).toBe('What failed?');
        expect(payload.existingThemes).toEqual(['stopped working']);
        expect(payload.evidence).toEqual({ reviews: [] });
    });

    it('builds structured review analysis input', () => {
        const input = buildReviewAnalysisInput(
            { productName: 'Widget', platform: 'amazon' },
            'Any battery issues?',
            { reviews: [{ reviewId: 'r1', text: 'Died fast' }] },
            ['battery life']
        );
        expect(JSON.stringify(input.systemInstruction)).toContain('Widget');
        expect(input.contents).toEqual([
            {
                role: 'user',
                parts: [
                    {
                        text: JSON.stringify({
                            question: 'Any battery issues?',
                            existingThemes: ['battery life'],
                            evidence: {
                                reviews: [{ reviewId: 'r1', text: 'Died fast' }],
                            },
                        }),
                    },
                ],
            },
        ]);
    });

    it('requires a server key before sending reviews', async () => {
        await expect(
            analyzeReviewBatch('Question', '{"reviews":[]}', {
                apiKey: '',
            })
        ).rejects.toMatchObject({
            code: 'GEMINI_NOT_CONFIGURED',
            status: 503,
        });
        expect(GoogleGenAI).not.toHaveBeenCalled();
        expect(generateContent).not.toHaveBeenCalled();
    });

    it.each([
        [
            async () => {
                throw new Error('HTTP 429');
            },
            'provider error',
        ],
        [
            async () => sdkResponse({ reviews: [] }, 'MAX_TOKENS'),
            'truncated response',
        ],
        [
            async () => sdkResponse({ reviews: [], outOfScope: undefined }),
            'missing scope flag',
        ],
        [
            async () => ({ candidates: [], text: '{}' }),
            'missing candidate',
        ],
        [
            async () => sdkResponse('{', 'STOP'),
            'malformed JSON',
        ],
        [
            async () => ({ candidates: [{ finishReason: 'STOP' }], text: null }),
            'missing text',
        ],
    ])('returns a safe error for %s', async (impl) => {
        generateContent.mockImplementation(impl);

        await expect(
            analyzeReviewBatch('Question', '{"reviews":[]}', {
                apiKey: 'fake-key',
            })
        ).rejects.toMatchObject({
            code: 'UPSTREAM_PROVIDER_ERROR',
            status: 502,
        });
    });

    it('does not expose the key or review text on a transport failure', async () => {
        generateContent.mockRejectedValue(
            new Error('fake-key private fake review')
        );

        const error = await analyzeReviewBatch(
            'Question',
            JSON.stringify({ reviews: [{ text: 'private fake review' }] }),
            { apiKey: 'fake-key' }
        ).catch((failure) => failure);

        expect(error.message).not.toContain('fake-key');
        expect(error.message).not.toContain('private fake review');
    });
});