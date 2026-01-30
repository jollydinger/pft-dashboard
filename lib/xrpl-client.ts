import https from 'https'
import { URL } from 'url'

const RPC_ENDPOINT = 'https://rpc.testnet.postfiat.org/'

export interface LedgerTransaction {
  // Post Fiat transactions are flat objects, not nested
  Account?: string
  Destination?: string
  TransactionType?: string
  CloseTime?: number
  LedgerSequence?: number
  metaData?: {
    TransactionResult?: string
    [key: string]: any
  }
  // Also support nested format for compatibility
  tx?: {
    Account?: string
    Destination?: string
    TransactionType?: string
    date?: number
    [key: string]: any
  }
  meta?: {
    TransactionResult?: string
    [key: string]: any
  }
  [key: string]: any
}

export interface LedgerInfo {
  ledger_index: number
  ledger_hash: string
  ledger_time: number
  transactions?: LedgerTransaction[]
}

interface JsonRpcRequest {
  method: string
  params: any[]
}

interface JsonRpcResponse {
  result?: any
  error?: {
    code: number
    message: string
  }
}

async function rpcRequest(command: string, params: any = {}): Promise<any> {
  try {
    console.log(`Making RPC request: ${command}`, { params })
    
    // XRPL HTTP JSON-RPC format
    const requestBody = {
      method: command,
      params: [params],
    }

    const url = new URL(RPC_ENDPOINT)
    const postData = JSON.stringify(requestBody)

    const response = await new Promise<{ statusCode: number; statusMessage: string; data: string }>((resolve, reject) => {
      const options = {
        hostname: url.hostname,
        port: url.port || 443,
        path: url.pathname || '/',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
        },
        // Allow self-signed certificates for testnet
        rejectUnauthorized: false,
        timeout: 30000, // 30 seconds
      }

      const req = https.request(options, (res) => {
        let data = ''
        res.on('data', (chunk) => {
          data += chunk
        })
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode || 500,
            statusMessage: res.statusMessage || '',
            data,
          })
        })
      })

      req.on('error', (error) => {
        console.error(`Request error for ${command}:`, error)
        reject(error)
      })

      req.on('timeout', () => {
        req.destroy()
        reject(new Error('Request timeout'))
      })

      req.write(postData)
      req.end()
    })

    if (response.statusCode !== 200) {
      console.error(`HTTP error response:`, {
        status: response.statusCode,
        statusMessage: response.statusMessage,
        body: response.data,
      })
      throw new Error(`HTTP error! status: ${response.statusCode}, body: ${response.data}`)
    }

    const data: JsonRpcResponse = JSON.parse(response.data)
    console.log(`RPC response for ${command}:`, { hasResult: !!data.result, hasError: !!data.error })

    if (data.error) {
      console.error(`RPC error details:`, data.error)
      throw new Error(`RPC error: ${data.error.message} (code: ${data.error.code})`)
    }

    if (data.result === undefined) {
      throw new Error('Invalid response from RPC server - no result field')
    }

    return data.result
  } catch (error) {
    console.error(`RPC request failed for ${command}:`, error)
    if (error instanceof Error) {
      console.error(`Error details:`, {
        name: error.name,
        message: error.message,
        stack: error.stack,
      })
    }
    throw error
  }
}

export async function disconnectClient(): Promise<void> {
  // No-op for HTTP-based client
}

export async function getLedgerInfo(ledgerIndex?: number | string): Promise<LedgerInfo> {
  try {
    // Try with expand first, fallback to without expand if needed
    const result = await rpcRequest('ledger', {
      ledger_index: ledgerIndex || 'validated',
      transactions: true,
      expand: true,
      binary: false,
    })

    if (!result) {
      throw new Error('Invalid response from XRPL server')
    }

    // Debug: Log transaction structure - check first few ledgers only
    if (!ledgerIndex || (typeof ledgerIndex === 'number' && ledgerIndex % 100 === 0) || ledgerIndex === 'validated') {
      console.log(`Ledger ${ledgerIndex || 'validated'} result keys:`, Object.keys(result))
      if (result.transaction_count !== undefined) {
        console.log(`Ledger ${ledgerIndex || 'validated'} transaction_count field:`, result.transaction_count)
      }
      if (result.transactions) {
        const txIsArray = Array.isArray(result.transactions)
        const txCount = txIsArray ? result.transactions.length : Object.keys(result.transactions).length
        console.log(`Ledger ${ledgerIndex || 'validated'} has ${txCount} transactions (isArray: ${txIsArray})`)
        if (txCount > 0) {
          const firstTx = txIsArray ? result.transactions[0] : Object.values(result.transactions)[0]
          console.log('First transaction keys:', Object.keys(firstTx))
        } else {
          console.log(`Ledger ${ledgerIndex || 'validated'} transactions array/object is empty`)
        }
      } else {
        console.log(`Ledger ${ledgerIndex || 'validated'} has no transactions field. Available keys:`, Object.keys(result))
      }
    }

    // Post Fiat RPC returns transactions nested in result.ledger.transactions
    const ledgerData = result.ledger || result
    const transactionsData = ledgerData.transactions || result.transactions

    // Handle transactions as either array or object
    let transactions: LedgerTransaction[] = []
    if (transactionsData) {
      if (Array.isArray(transactionsData)) {
        transactions = transactionsData
      } else if (typeof transactionsData === 'object') {
        // Convert object to array
        transactions = Object.values(transactionsData)
      }
    }

    // Get ledger time from ledger.close_time or ledger_time
    const ledgerTime = ledgerData.close_time || result.ledger_time || result.close_time
    
    console.log(`Parsed ${transactions.length} transactions for ledger ${ledgerIndex || 'validated'}`)

    return {
      ledger_index: result.ledger_index || ledgerData.ledger_index,
      ledger_hash: result.ledger_hash || ledgerData.ledger_hash,
      ledger_time: ledgerTime,
      transactions,
    }
  } catch (error) {
    console.error(`Error fetching ledger ${ledgerIndex || 'validated'}:`, error)
    throw error
  }
}

export async function getCurrentLedgerIndex(): Promise<number> {
  const ledgerInfo = await getLedgerInfo()
  return ledgerInfo.ledger_index
}

export async function getLedgersInRange(
  startIndex: number,
  endIndex: number
): Promise<LedgerInfo[]> {
  const ledgers: LedgerInfo[] = []
  
  for (let i = startIndex; i <= endIndex; i++) {
    try {
      const ledger = await getLedgerInfo(i)
      ledgers.push(ledger)
    } catch (error) {
      console.error(`Error fetching ledger ${i}:`, error)
    }
  }
  
  return ledgers
}

export async function getRecentLedgers(days: number = 7): Promise<LedgerInfo[]> {
  try {
    console.log(`Fetching ledgers for the last ${days} days...`)
    const currentLedger = await getCurrentLedgerInfo()
    console.log(`Current ledger index: ${currentLedger.ledger_index}, time: ${currentLedger.ledger_time}`)
    
    const currentTime = currentLedger.ledger_time
    
    const secondsPerDay = 86400
    const targetTime = currentTime - (days * secondsPerDay)
    
    const ledgers: LedgerInfo[] = []
    let ledgerIndex = currentLedger.ledger_index
    
    const batchSize = 20
    let batch: Promise<LedgerInfo | null>[] = []
    
    while (ledgerIndex > 0) {
      batch.push(
        getLedgerInfo(ledgerIndex).catch((error) => {
          console.error(`Failed to fetch ledger ${ledgerIndex}:`, error)
          return null
        })
      )
      
      if (batch.length >= batchSize) {
        const results = await Promise.all(batch)
        const validLedgers = results.filter((ledger): ledger is LedgerInfo => ledger !== null)
        
        for (const ledger of validLedgers) {
          if (ledger.ledger_time < targetTime) {
            ledgerIndex = 0
            break
          }
          ledgers.push(ledger)
        }
        
        if (ledgerIndex === 0) break
        
        const oldestLedger = validLedgers[validLedgers.length - 1]
        if (oldestLedger && oldestLedger.ledger_time < targetTime) {
          break
        }
        
        batch = []
      }
      
      ledgerIndex--
      
      if (ledgers.length > 500) {
        break
      }
    }
    
    if (batch.length > 0) {
      const results = await Promise.all(batch)
      const validLedgers = results.filter((ledger): ledger is LedgerInfo => ledger !== null)
      for (const ledger of validLedgers) {
        if (ledger.ledger_time >= targetTime) {
          ledgers.push(ledger)
        }
      }
    }
    
    const sortedLedgers = ledgers.sort((a, b) => a.ledger_index - b.ledger_index)
    console.log(`Retrieved ${sortedLedgers.length} ledgers`)
    return sortedLedgers
  } catch (error) {
    console.error('Error in getRecentLedgers:', error)
    throw error
  }
}

export async function getCurrentLedgerInfo(): Promise<LedgerInfo> {
  return await getLedgerInfo()
}

export interface AccountTransaction {
  Account?: string
  Destination?: string
  TransactionType?: string
  CloseTime?: number
  date?: number
  LedgerSequence?: number
  metaData?: {
    TransactionResult?: string
    [key: string]: any
  }
  meta?: {
    TransactionResult?: string
    [key: string]: any
  }
  tx?: {
    Account?: string
    Destination?: string
    TransactionType?: string
    date?: number
    [key: string]: any
  }
  [key: string]: any
}

export async function getAccountTransactions(
  account: string,
  days: number = 7
): Promise<AccountTransaction[]> {
  try {
    console.log(`Fetching transactions for account ${account} for the last ${days} days...`)
    
    const RIPPLE_EPOCH = 946684800
    const currentTime = Math.floor(Date.now() / 1000) - RIPPLE_EPOCH
    const secondsPerDay = 86400
    const targetTime = currentTime - (days * secondsPerDay)
    
    const allTransactions: AccountTransaction[] = []
    let marker: string | undefined = undefined
    let hasMore = true
    
    while (hasMore) {
      const params: any = {
        account,
        ledger_index_min: -1,
        ledger_index_max: -1,
        binary: false,
        forward: false,
        limit: 400,
      }
      
      if (marker) {
        params.marker = marker
      }
      
      const result = await rpcRequest('account_tx', params)
      
      if (!result || !result.transactions) {
        console.log('No transactions found or invalid response')
        break
      }
      
      const transactions = Array.isArray(result.transactions) 
        ? result.transactions 
        : []
      
      for (const txData of transactions) {
        // account_tx returns transactions in format: { tx: {...}, meta: {...} }
        const tx = txData.tx || txData
        const meta = txData.meta || txData.metaData
        
        // Get transaction date - prefer date field, then CloseTime
        const txDate = tx.date || tx.CloseTime || txData.date || txData.CloseTime
        
        if (!txDate) {
          continue
        }
        
        // Check if transaction is too old
        if (txDate < targetTime) {
          hasMore = false
          break
        }
        
        // Flatten transaction structure for consistency
        const flattenedTx: AccountTransaction = {
          ...tx,
          Account: tx.Account,
          Destination: tx.Destination,
          TransactionType: tx.TransactionType,
          CloseTime: tx.CloseTime || tx.date,
          date: tx.date || tx.CloseTime,
          LedgerSequence: tx.LedgerSequence || tx.ledger_index,
          metaData: meta || txData.metaData,
          meta: meta || txData.meta,
        }
        
        allTransactions.push(flattenedTx)
      }
      
      // Check for pagination marker
      marker = result.marker
      hasMore = !!marker
      
      // Safety limit to prevent infinite loops
      if (allTransactions.length > 10000) {
        console.log('Reached safety limit of 10000 transactions')
        break
      }
    }
    
    console.log(`Retrieved ${allTransactions.length} transactions for account ${account}`)
    return allTransactions
  } catch (error) {
    console.error(`Error fetching account transactions for ${account}:`, error)
    throw error
  }
}
