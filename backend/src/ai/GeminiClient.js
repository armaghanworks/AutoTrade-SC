'use strict';
const { AiServiceError } = require('../errors');

// The only class that talks to the Gemini API. It never sees personal data:
// only the buyer's preferences and public ad details are sent (FR-REC-4).
class GeminiClient {
  constructor({ apiKey, model, timeoutMs = 10000, fetchImpl = globalThis.fetch }) {
    this.apiKey = apiKey;
    this.model = model;
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl;
  }

  #prompt(prefs, shortlist, mode) {
    const rent = mode === 'RENT';
    return [
      rent ? 'You help a renter choose a car or bike to rent by the day on a marketplace.' : 'You help a buyer choose vehicles on a marketplace.',
      rent ? 'Prefer a rent per day inside the budget, vehicles that are free on the wanted days (or available now), the right type and a nearby city.' : null,
      'Choose the best matches ONLY from the list of ads below. Never invent an ad or an id.',
      'Return JSON only, in exactly this form, with at most 5 items:',
      '{"recommendations":[{"id":<number from the list>,"reason":"<one short sentence>"}]}',
      '',
      (rent ? 'Renter preferences: ' : 'Buyer preferences: ') + JSON.stringify(prefs),
      'Available ads: ' + JSON.stringify(shortlist),
    ].filter((line) => line !== null).join('\n');
  }

  // Returns the raw array from the model. Any problem becomes an AiServiceError so the caller can use fallback scoring.
  // mode: 'BUY' (default) or 'RENT' (changes only the instructions, never the safety checks done afterwards)
  async rank(prefs, shortlist, { mode = 'BUY' } = {}) {
    if (!this.apiKey) throw new AiServiceError('AI service is not configured.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
      const res = await this.fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: this.#prompt(prefs, shortlist, mode) }] }],
          generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
        }),
        signal: controller.signal,
      });
      if (!res.ok) throw new AiServiceError(`AI service answered with status ${res.status}.`);
      const body = await res.json();
      const text = body?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== 'string') throw new AiServiceError('AI service returned no text.');
      const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
      if (!parsed || !Array.isArray(parsed.recommendations)) throw new AiServiceError('AI reply had the wrong shape.');
      return parsed.recommendations;
    } catch (err) {
      if (err instanceof AiServiceError) throw err;
      throw new AiServiceError(err.name === 'AbortError' ? 'AI service timed out.' : 'AI service could not be used.');
    } finally {
      clearTimeout(timer);
    }
  }
}
module.exports = GeminiClient;
