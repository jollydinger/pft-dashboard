# Post Fiat Network Momentum Dashboard

A Next.js dashboard that tracks and visualizes key network momentum metrics for the Post Fiat blockchain network, including daily active wallets and transaction volume.

## Features

- **Daily Active Wallets**: Tracks unique sender/receiver addresses per day
- **Daily Transaction Volume**: Counts total transactions per day
- **7-Day History**: Displays metrics for the last 7 days
- **Real-time Data**: Fetches data directly from Post Fiat testnet RPC

## Tech Stack

- **Next.js 14** - React framework with App Router
- **TypeScript** - Type-safe development
- **Tailwind CSS** - Styling
- **xrpl.js** - XRPL client library for RPC connections
- **Recharts** - Chart visualization library
- **date-fns** - Date utility functions

## Setup

1. Install dependencies:
```bash
npm install
```

2. Run the development server:
```bash
npm run dev
```

3. Open [http://localhost:3000](http://localhost:3000) in your browser

## Configuration

The dashboard connects to the Post Fiat testnet RPC endpoint:
- **WebSocket**: `wss://rpc.testnet.postfiat.org:6007`
- **JSON-RPC**: `https://rpc.testnet.postfiat.org/`

To change the RPC endpoint, edit `lib/xrpl-client.ts` and update the `RPC_ENDPOINT` constant.

## Project Structure

```
├── app/
│   ├── api/
│   │   └── metrics/
│   │       └── route.ts          # API endpoint for metrics
│   ├── globals.css               # Global styles
│   ├── layout.tsx                # Root layout
│   └── page.tsx                  # Dashboard page
├── lib/
│   ├── xrpl-client.ts            # RPC client for Post Fiat
│   └── metrics-calculator.ts     # Metrics calculation logic
└── package.json                  # Dependencies
```

## How It Works

1. The dashboard fetches recent ledger history from Post Fiat testnet
2. Transactions are parsed to extract sender/receiver addresses
3. Metrics are calculated for each day:
   - **Daily Active Wallets**: Unique addresses that sent or received transactions
   - **Daily Transaction Volume**: Total number of successful transactions
4. Data is visualized using line and bar charts

## Building for Production

```bash
npm run build
npm start
```

## Notes

- The dashboard recalculates metrics on each refresh (no database)
- Data fetching may take some time depending on network conditions
- Only successful transactions (`tesSUCCESS`) are counted
- Dates are calculated using UTC timezone
