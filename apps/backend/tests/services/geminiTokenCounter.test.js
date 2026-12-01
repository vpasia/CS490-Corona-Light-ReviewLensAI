import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const countTokens = jest.fn();
const GoogleGenAI = jest.fn(() => ({
    models: {
        countTokens,
    },
}));

jest.unstable_mockModule('@google/genai', () => ({
    GoogleGenAI,
}));

const { countGeminiTokens } = await import(
    '../../src/services/geminiTokenCounter.js'
);

beforeEach(() => {
    countTokens.mockReset();
    GoogleGenAI.mockClear();
});

describe('Gemini token counting', () => {
    it('counts the exact text supplied for the analysis model', async () => {
        countTokens.mockResolvedValue({ totalTokens: 17 });

        const tokens = await countGeminiTokens('Saved review evidence', {
            apiKey: 'fake-key',
            timeoutMs: 5000,
        });

        expect(tokens).toBe(17);
        expect(GoogleGenAI).toHaveBeenCalledWith({
            apiKey: 'fake-key',
            httpOptions: { timeout: 5000 },
        });
        expect(countTokens).toHaveBeenCalledWith({
            model: 'gemini-3.5-flash-lite',
            contents: [
                {
                    role: 'user',
                    parts: [{ text: 'Saved review evidence' }],
                },
            ],
        });
    });

    it('requires a backend key before calling the provider', async () => {
        await expect(
            countGeminiTokens('Review text', { apiKey: '' })
        ).rejects.toMatchObject({
            code: 'GEMINI_NOT_CONFIGURED',
            status: 503,
        });
        expect(GoogleGenAI).not.toHaveBeenCalled();
        expect(countTokens).not.toHaveBeenCalled();
    });

    it.each([
        {
            impl: async () => {
                throw new Error('HTTP 429');
            },
            code: 'UPSTREAM_PROVIDER_ERROR',
        },
        {
            impl: async () => ({ totalTokens: -1 }),
            code: 'UPSTREAM_PROVIDER_ERROR',
        },
        {
            impl: async () => ({ totalTokens: 1.5 }),
            code: 'UPSTREAM_PROVIDER_ERROR',
        },
    ])('returns a safe $code for provider failures', async ({ impl, code }) => {
        countTokens.mockImplementation(impl);

        await expect(
            countGeminiTokens('private fake review', {
                apiKey: 'fake-key',
            })
        ).rejects.toMatchObject({ code, status: 502 });
    });

    it(
        'returns a safe error for network failure or timeout',
        async () => {
            for (const impl of [
                async () => {
                    throw new Error('private fake review');
                },
                () =>
                    new Promise((_, reject) =>
                        setTimeout(() => reject(new Error('timeout')), 1)
                    ),
            ]) {
                countTokens.mockImplementation(impl);

                await expect(
                    countGeminiTokens('private fake review', {
                        apiKey: 'fake-key',
                        timeoutMs: 1,
                    })
                ).rejects.toMatchObject({
                    code: 'UPSTREAM_PROVIDER_ERROR',
                    status: 502,
                });
            }
        },
        10000
    );

    it('does not expose review text or key material in a provider error', async () => {
        countTokens.mockRejectedValue(
            new Error('fake-key private fake review')
        );

        const error = await countGeminiTokens('private fake review', {
            apiKey: 'fake-key',
        }).catch((failure) => failure);

        expect(error.message).not.toContain('private fake review');
        expect(error.message).not.toContain('fake-key');
    });
});