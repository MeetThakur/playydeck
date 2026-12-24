import { describe, expect, it } from 'vitest';
import { RankPromptSchema } from '@whoami/shared';
import { RANK_PROMPTS } from '../src/rankpanic/prompts.js';

describe('Rank Panic prompt deck', () => {
  it('has 110 different titles', () => {
    expect(RANK_PROMPTS).toHaveLength(110);
    expect(new Set(RANK_PROMPTS.map((p) => p.title.trim().toLowerCase())).size).toBe(110);
  });

  it.each(RANK_PROMPTS)('has five distinct readable options for $title', (prompt) => {
    expect(RankPromptSchema.safeParse(prompt).success).toBe(true);
    expect(prompt.title.length).toBeLessThanOrEqual(60);
    expect(prompt.top.length).toBeLessThanOrEqual(24);
    expect(prompt.bottom.length).toBeLessThanOrEqual(24);
    expect(prompt.options).toHaveLength(5);
    expect(new Set(prompt.options.map((option) => option.trim().toLowerCase())).size).toBe(5);
    for (const option of prompt.options) expect(option.length).toBeLessThanOrEqual(42);
  });
});
