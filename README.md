# Seybings

Seybings is a personal savings and spending tracker built to answer a simple question: **Where did my money go, and how did I spend it?**

When money is spread across cash, e-wallets, or other accounts, it can be hard to keep a clear picture of it all. Seybings lets you record account balances, allocate funds to goals and planned spending, and track transactions in one place. It is a personal tracking tool; it does not connect to banks or move real money.

## What you can do

- Add or spend unallocated money in accounts such as PBN, GCash, cash, or your own labels.
- Transfer available money between accounts.
- Create account-linked savings goals and spending buckets, each with a history of deposits and spending.
- Add due dates, track goal status, hide balances, exclude goals from Total Saved, and archive goals.
- Reserve money for upcoming bucket expenses and set category labels.
- Set recurring deposit reminders by day, week, payday, or month. Reminders never move money automatically; record each deposit manually.
- Undo the latest transaction and export or import a backup of accounts, goals, buckets, activity, reminders, and amount-visibility preference.
- Install the app on your phone and use it offline after opening it online once.

## How to use Seybings

1. **Set up your accounts.** Keep the default PBN account or add the places where you keep money, such as GCash or cash. Add or spend available money directly in each account, or transfer available funds between accounts.
2. **Create a goal or bucket.** Goals and buckets are allocations within an account, not additional money. Choose an account and add available funds to set money aside; spending from that allocation reduces both the allocation and the account balance.
3. **Track plans and progress.** Add optional due dates to goals and buckets. A bucket can reserve its remaining target from available money for a planned expense. Goal cards show progress and an estimated amount to save per payday when a due date is set.
4. **Record recurring deposits manually.** Create reminders for a chosen account and optional goal. When a reminder is due, choose **Record deposit** only after the money actually arrives.
5. **Review activity and keep a backup.** Accounts, goals, and buckets each have their own activity history. Use Export to save a backup file; Import restores the saved data and preferences.

Total Saved reflects account cash, with goals excluded from the total subtracted when their **Include in Total Saved** option is turned off. Amounts are visible by default; use **Hide amounts** for privacy. Seybings keeps data in your browser on your device; it is not automatically synced between devices. Avoid clearing the browser’s site data unless you have exported a backup.

## Install Seybings

Seybings is a web app that can be installed from its website; it is not an App Store or Google Play download. Open [Seybings](https://savings-jars-ten.vercel.app) on the device where you want to use it, then follow the instructions for that device.

### iPhone or iPad

1. Open the link above in **Safari** while connected to the internet.
2. Tap **Share** (the square with the up arrow).
3. Scroll through the share sheet and tap **Add to Home Screen**. If it is not visible, look under **Edit Actions**.
4. Confirm the name and tap **Add**.
5. Launch Seybings from the new icon on your Home Screen.

### Android

1. Open the link above in **Chrome** while connected to the internet.
2. Open Chrome’s **⋮** menu and tap **Install app** or **Add to Home screen**.
3. Follow the prompt to install, then launch Seybings from your Home Screen or app list.

### Desktop

Open the link in **Chrome** or **Microsoft Edge**. Select the install icon in the address bar, or open the browser menu and choose **Install Seybings** (wording may vary by browser).

### Use offline

Open Seybings while online and let the page finish loading at least once before going offline. The app files are cached for offline use; your goals and account data are saved locally in that browser on that device and are not automatically synced elsewhere. Export a backup regularly, and do not clear the browser’s site data if you want to keep your saved information.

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

## Created by DREITOTI.
Copyright © 2026 DREITOTI. All rights reserved. No permission is granted to copy, modify, or redistribute this software without written permission
