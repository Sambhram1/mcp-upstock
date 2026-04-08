import { describe, it, expect } from 'vitest'
import { buildMessages, type StoredMessage } from '@/lib/llm'

describe('llm helpers', () => {
  it('builds correct OpenAI message format', () => {
    const messages: StoredMessage[] = [
      { role: 'user', content: 'Hello', tool_calls: null },
      { role: 'assistant', content: 'Hi there', tool_calls: null },
    ]
    const result = buildMessages(messages)
    expect(result).toHaveLength(2)
    expect(result[0]).toEqual({ role: 'user', content: 'Hello' })
    expect(result[1]).toEqual({ role: 'assistant', content: 'Hi there' })
  })

  it('filters out messages with null content', () => {
    const messages: StoredMessage[] = [
      { role: 'user', content: 'Hello', tool_calls: null },
      { role: 'assistant', content: null, tool_calls: null },
    ]
    const result = buildMessages(messages)
    expect(result).toHaveLength(1)
    expect(result[0].role).toBe('user')
  })

  it('filters out messages with empty string content', () => {
    const messages: StoredMessage[] = [
      { role: 'user', content: 'Hello', tool_calls: null },
      { role: 'assistant', content: '', tool_calls: null },
    ]
    const result = buildMessages(messages)
    expect(result).toHaveLength(1)
  })
})
