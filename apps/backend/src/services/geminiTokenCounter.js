import { AppError } from '../utils/AppError.js';
import { GoogleGenAI } from '@google/genai';

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

export async function countGeminiTokens(
    text,
    {
        apiKey = process.env.GEMINI_API_KEY,
        timeoutMs = 10000,
    } = {}
) {
    if (typeof apiKey !== 'string' || !apiKey.trim()) {
        throw new AppError(
            503,
            'GEMINI_NOT_CONFIGURED',
            'Question analysis is not configured. Contact the team administrator.'
        );
    }

    const ai = new GoogleGenAI({ 
        apiKey,
        httpOptions: {
            timeout: timeoutMs
        } 
    });

    try {
        const response = await ai.models.countTokens({
            model: MODEL,
            contents: [{ role: 'user', parts: [{ text }] }],
        })

        if (!Number.isSafeInteger(response.totalTokens) || response.totalTokens < 0) {
            throw new Error('Invalid Gemini token count.');
        }

        return response.totalTokens;
    } catch (error) {
        console.error(error);

        throw new AppError(
            502,
            'UPSTREAM_PROVIDER_ERROR',
            'Question analysis is temporarily unavailable. Try again later.'
        );
    } 
}