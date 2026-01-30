import { NextResponse } from 'next/server'
import { getAccountTransactions, disconnectClient } from '@/lib/xrpl-client'
import { calculateMetrics, getDailyActiveWallets, getDailyCompletedTasks } from '@/lib/metrics-calculator'

export const dynamic = 'force-dynamic'

const REWARD_WALLET_ADDRESS = 'rGBKxoTcavpfEso7ASRELZAMcCMqKa8oFk'

export async function GET() {
  try {
    console.log('Fetching account transactions for reward wallet...')
    const transactions = await getAccountTransactions(REWARD_WALLET_ADDRESS, 7)
    console.log(`Fetched ${transactions.length} transactions`)
    
    if (transactions.length === 0) {
      return NextResponse.json({
        error: 'No transaction data available',
      }, { status: 500 })
    }
    
    const metrics = calculateMetrics(transactions)
    console.log('Calculated metrics:', JSON.stringify(metrics, null, 2))
    const dailyActiveWallets = getDailyActiveWallets(metrics)
    const dailyCompletedTasks = getDailyCompletedTasks(metrics)
    
    await disconnectClient()
    
    return NextResponse.json({
      dailyActiveWallets,
      dailyCompletedTasks,
      lastUpdated: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Error fetching metrics:', error)
    
    // Log full error details
    if (error instanceof Error) {
      console.error('Error name:', error.name)
      console.error('Error message:', error.message)
      console.error('Error stack:', error.stack)
    }
    
    try {
      await disconnectClient()
    } catch (disconnectError) {
      console.error('Error disconnecting client:', disconnectError)
    }
    
    return NextResponse.json({
      error: 'Failed to fetch metrics',
      message: error instanceof Error ? error.message : 'Unknown error',
      details: error instanceof Error ? error.stack : String(error),
    }, { status: 500 })
  }
}
