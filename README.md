# Seybings

Seybings is a personal savings and spending tracker built to answer a simple question: **Where did my money go, and how did I spend it?**

When money is spread across cash, e-wallets, or other accounts, it can be hard to keep a clear picture of it all. Seybings lets you manually record deposits and spending against your goals and accounts, so you can see your balances and recent activity in one place. It is a personal tracking tool; it does not connect to banks or move real money.

## What you can do

- Create savings goals and track progress toward each target.
- Add accounts such as PBN, GCash, cash, or your own labels.
- Record deposits and spending against a selected account for each goal.
- Review recent activity, including the goal, account, date, and amount.
- Export and import a backup of your goals, accounts, and activity.
- Install the app on your phone and use it offline after opening it online once.

## How to use Seybings

1. **Set up your accounts.** Keep the default PBN account or add the places where you keep money, such as GCash or cash.
2. **Create a goal.** Enter a name and target amount, for example “New Gear.”
3. **Record money as you go.** On a goal, select the account the money came from or went to. Add a preset or custom deposit, or record spending. Spending cannot exceed the balance in that selected account for the goal.
4. **Review your progress.** The app shows each goal’s total, progress toward its target, and balance by account. Recent activity helps you see what you recorded.
5. **Keep a backup.** Use Export to save a backup file. Import restores goals, accounts, and activity from a backup file.

Removing an account transfers its goal balances to the first remaining account. Seybings keeps data in your browser on your device; it is not automatically synced between devices. Avoid clearing the browser’s site data unless you have exported a backup.

## Install and use offline

Open [Seybings](https://savings-jars-ten.vercel.app) while online, then use your browser’s **Install app** or **Add to Home Screen** option. After the app has loaded and cached its files, you can open it offline. Your data remains stored locally in that browser.

## Run locally

Requirements: Node.js and npm.

```sh
npm install
npm run dev
```

## Build for production

```sh
npm run build
npm run preview
```
