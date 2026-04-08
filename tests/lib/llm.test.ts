import { describe, it, expect } from 'vitest'
import { buildMessagesForClaude, extractTextFromContent } from '@/lib/llm'

describe('llm helpers', () => {
  it('builds correct message format for Claude', () => {
    const messages = buildMessagesForClaude([
      { role: 'user', content: 'Hello', tool_calls: null },
      { role: 'assistant', content: 'Hi there', tool_calls: null },
    ])
    expect(messages).toHaveLength(2)
    expect(messages[0]).toEqual({ role: 'user', content: 'Hello' })
    expect(messages[1]).toEqual({ role: 'assistant', content: 'Hi there' })
  })

  it('filters out messages with null content', () => {
    const messages = buildMessagesForClaude([
      { role: 'user', content: 'Hello', tool_calls: null },
      { role: 'assistant', content: null, tool_calls: null },
    ])
    expect(messages).toHaveLength(1)
  })

  it('extracts text from Claude content blocks', () => {
    // Use a cast to avoid needing every field of the full TextBlock type in tests
    const blocks = [{ type: 'text', text: 'Hello world', citations: [] }] as Parameters<
      typeof extractTextFromContent
    >[0]
    expect(extractTextFromContent(blocks)).toBe('Hello world')
  })

  it('returns empty string for non-text blocks', () => {
    const blocks = [
      { type: 'tool_use', id: 'x', name: 'foo', input: {} },
    ] as Parameters<typeof extractTextFromContent>[0]
    expect(extractTextFromContent(blocks)).toBe('')
  })
})
