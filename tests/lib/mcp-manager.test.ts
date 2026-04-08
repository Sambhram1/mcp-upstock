import { describe, it, expect, vi } from 'vitest'
import { MCPManager } from '@/lib/mcp-manager'

// MCPManager uses @modelcontextprotocol/sdk's StdioClientTransport which manages
// its own child_process.spawn internally. This test verifies structure and interface only.
// Full integration tests require a real MCP binary (out of scope for unit tests).
vi.mock('child_process', () => ({
  spawn: vi.fn(() => ({
    stdin: { write: vi.fn(), end: vi.fn() },
    stdout: { on: vi.fn() },
    stderr: { on: vi.fn() },
    on: vi.fn(),
    kill: vi.fn(),
    pid: 12345,
  })),
}))

describe('MCPManager', () => {
  it('creates an instance with server config', () => {
    const manager = new MCPManager({
      id: 'test-server',
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
      env: {},
    })
    expect(manager).toBeDefined()
  })

  it('has getTools, callTool, and cleanup methods', () => {
    const manager = new MCPManager({
      id: 'test-server',
      command: 'node',
      args: ['server.js'],
      env: {},
    })
    expect(typeof manager.getTools).toBe('function')
    expect(typeof manager.callTool).toBe('function')
    expect(typeof manager.cleanup).toBe('function')
  })
})
