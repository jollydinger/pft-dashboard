import { AccountTransaction } from './xrpl-client'
import { format, startOfDay } from 'date-fns'

export interface DailyMetric {
  date: string
  activeWallets: number
  completedTasks: number
}

const RIPPLE_EPOCH = 946684800

function rippleTimeToDate(rippleTime: number): Date {
  return new Date((rippleTime + RIPPLE_EPOCH) * 1000)
}

function getDateKey(date: Date): string {
  return format(startOfDay(date), 'yyyy-MM-dd')
}

const REWARD_WALLET_ADDRESS = 'rGBKxoTcavpfEso7ASRELZAMcCMqKa8oFk'

export function calculateMetrics(transactions: AccountTransaction[]): DailyMetric[] {
  const dailyData: Map<string, { wallets: Set<string>, taskCount: number }> = new Map()
  
  let totalProcessed = 0
  let totalSkipped = 0
  
  for (const tx of transactions) {
    totalProcessed++
    
    // Filter for Payment transactions from the reward wallet
    const account = tx.Account || tx.tx?.Account
    const transactionType = tx.TransactionType || tx.tx?.TransactionType
    
    if (account !== REWARD_WALLET_ADDRESS) {
      totalSkipped++
      continue
    }
    
    if (transactionType !== 'Payment') {
      totalSkipped++
      continue
    }
    
    // Check for successful transaction
    const meta = tx.metaData || tx.meta
    const isSuccess = 
      meta?.TransactionResult === 'tesSUCCESS' ||
      (meta && typeof meta.TransactionResult === 'string' && meta.TransactionResult.startsWith('tes')) ||
      !meta // If no meta field, assume success
    
    if (!isSuccess) {
      totalSkipped++
      continue
    }
    
    // Get transaction date
    const txTime = tx.CloseTime || tx.date || tx.tx?.CloseTime || tx.tx?.date
    if (!txTime) {
      totalSkipped++
      continue
    }
    
    const txDate = rippleTimeToDate(txTime)
    const dateKey = getDateKey(txDate)
    
    if (!dailyData.has(dateKey)) {
      dailyData.set(dateKey, {
        wallets: new Set<string>(),
        taskCount: 0,
      })
    }
    
    const dayData = dailyData.get(dateKey)!
    
    // Count as completed task
    dayData.taskCount++
    
    // Extract destination wallet address
    const destination = tx.Destination || tx.tx?.Destination
    if (destination && destination !== REWARD_WALLET_ADDRESS) {
      dayData.wallets.add(destination)
    }
  }
  
  console.log(`Processed ${totalProcessed} transactions, skipped ${totalSkipped}`)
  console.log(`Daily data keys (dates with transactions):`, Array.from(dailyData.keys()))
  if (dailyData.size > 0) {
    const entries = Array.from(dailyData.entries())
    console.log(`Found ${entries.length} days with data`)
    entries.slice(0, 3).forEach(([date, data]) => {
      console.log(`  ${date}: ${data.taskCount} completed tasks, ${data.wallets.size} active wallets`)
    })
  } else {
    console.log('WARNING: No daily data found! Check date conversion.')
    if (transactions.length > 0) {
      const sampleTx = transactions[0]
      const sampleTime = sampleTx.CloseTime || sampleTx.date
      if (sampleTime) {
        const sampleDate = rippleTimeToDate(sampleTime)
        console.log(`Sample transaction CloseTime: ${sampleTime}, converted date: ${sampleDate.toISOString()}`)
      }
    }
  }
  
  // Get all dates from dailyData and sort them
  const allDates = Array.from(dailyData.keys()).sort()
  
  // If we have dates, use the most recent 7 days from the data
  // Otherwise, use the last 7 calendar days
  const metrics: DailyMetric[] = []
  
  if (allDates.length > 0) {
    // Use the most recent 7 days from actual data
    const recentDates = allDates.slice(-7)
    for (const dateKey of recentDates) {
      const dayData = dailyData.get(dateKey)!
      metrics.push({
        date: dateKey,
        activeWallets: dayData.wallets.size,
        completedTasks: dayData.taskCount,
      })
    }
  } else {
    // Fallback: last 7 calendar days
    const today = new Date()
    const sevenDaysAgo = new Date(today)
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
    
    for (let i = 0; i < 7; i++) {
      const date = new Date(sevenDaysAgo)
      date.setDate(date.getDate() + i)
      const dateKey = getDateKey(date)
      
      const dayData = dailyData.get(dateKey)
      metrics.push({
        date: dateKey,
        activeWallets: dayData?.wallets.size || 0,
        completedTasks: dayData?.taskCount || 0,
      })
    }
  }
  
  return metrics
}

export function getDailyActiveWallets(metrics: DailyMetric[]): Array<{ date: string; count: number }> {
  return metrics.map(m => ({
    date: m.date,
    count: m.activeWallets,
  }))
}

export function getDailyCompletedTasks(metrics: DailyMetric[]): Array<{ date: string; count: number }> {
  return metrics.map(m => ({
    date: m.date,
    count: m.completedTasks,
  }))
}
