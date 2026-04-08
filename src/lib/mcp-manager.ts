import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'

export interface MCPServerConfig {
  id: string
  command: string
  args: string[]
  env: Record<string, string>
  timeout?: number
}

export interface MCPTool {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export class MCPManager {
  private client: Client | null = null
  private transport: StdioClientTransport | null = null
  private config: MCPServerConfig
  private timeoutMs: number

  constructor(config: MCPServerConfig) {
    this.config = config
    this.timeoutMs = config.timeout ?? 30000
  }

  async connect(): Promise<void> {
    this.transport = new StdioClientTransport({
      command: this.config.command,
      args: this.config.args,
      env: { ...process.env, ...this.config.env } as Record<string, string>,
    })

    this.client = new Client(
      { name: 'cloud-agent-platform', version: '1.0.0' },
      { capabilities: {} }
    )

    await this.client.connect(this.transport)
  }

  async getTools(): Promise<MCPTool[]> {
    if (!this.client) await this.connect()
    const result = await this.client!.listTools()
    return result.tools.map((tool) => ({
      name: tool.name,
      description: tool.description ?? '',
      inputSchema: tool.inputSchema as Record<string, unknown>,
    }))
  }

  async callTool(name: string, input: Record<string, unknown>): Promise<unknown> {
    if (!this.client) await this.connect()

    const timer = setTimeout(() => this.cleanup(), this.timeoutMs)
    try {
      const result = await this.client!.callTool({ name, arguments: input })
      clearTimeout(timer)
      return result
    } catch (err) {
      clearTimeout(timer)
      throw err
    }
  }

  async cleanup(): Promise<void> {
    try {
      await this.transport?.close()
    } catch {}
    this.client = null
    this.transport = null
  }
}

export interface SpawnedMCP {
  tools: Array<{
    type: 'custom'
    name: string
    description: string
    input_schema: Record<string, unknown>
  }>
  managers: MCPManager[]
  callTool: (toolName: string, input: Record<string, unknown>) => Promise<unknown>
  cleanup: () => Promise<void>
}

/**
 * Spawn multiple MCP servers and collect their tools.
 * Returns a unified callTool() that routes to the correct server.
 */
export async function spawnMCPServers(configs: MCPServerConfig[]): Promise<SpawnedMCP> {
  const managers: MCPManager[] = configs.map((c) => new MCPManager(c))
  const toolToManager = new Map<string, MCPManager>()
  const allTools: SpawnedMCP['tools'] = []

  for (const manager of managers) {
    try {
      const tools = await manager.getTools()
      for (const tool of tools) {
        toolToManager.set(tool.name, manager)
        allTools.push({
          type: 'custom',
          name: tool.name,
          description: tool.description,
          input_schema: tool.inputSchema,
        })
      }
    } catch (err) {
      console.error(`MCP server failed to connect (${(manager as any).config.id}):`, err)
      await manager.cleanup()
    }
  }

  return {
    tools: allTools,
    managers,
    callTool: async (toolName, input) => {
      const manager = toolToManager.get(toolName)
      if (!manager) throw new Error(`No MCP server found for tool: ${toolName}`)
      return manager.callTool(toolName, input)
    },
    cleanup: async () => {
      await Promise.all(managers.map((m) => m.cleanup()))
    },
  }
}
