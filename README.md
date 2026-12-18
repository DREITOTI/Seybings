# Seybings

Seybings is a free personal savings and spending tracker built to answer a simple question: **Where did my money go, and how did I spend it?**

Open [Seybings](https://savings-jars-ten.vercel.app) in your browser—there is nothing to download. You can also add it to your phone's home screen for app-like access.

When money is spread across cash, e-wallets, or other accounts, it can be hard to keep a clear picture of it all. Seybings lets you record account balances, allocate funds to goals and planned spending, and track transactions in one place. It is a personal tracking tool; it does not connect to banks or move real money.

Use the app navigation to switch between **Overview**, **Money Locations**, **Deposit Reminders**, and **Your Goals**. Overview shows Total Money and shortcuts to the other sections.

## ✨ What you can do

- 💳 **Accounts:** Add accounts and track balances, deposits, spending, and account history.
- 🔁 **Transfers:** Move available money between accounts.
- 🎯 **Goals:** Create account-linked savings goals, set targets and due dates, and track progress and activity.
- 🪣 **Spending buckets:** Set aside money for planned expenses, add due dates and categories, and track spending.
- 📅 **Reminders:** Set daily, weekly, payday, or monthly deposit reminders. Reminders never move money automatically; record deposits manually when they happen.
- 📊 **Activity history:** Review activity for each account, goal, and bucket.
- 🙈 **Privacy and control:** Hide amounts, exclude goals from Total Money, manage goal status, and undo your latest transaction.
- 💾 **Backup:** Export or import your accounts, goals, buckets, activity, reminders, and preferences.
- 📲 **Installable and offline-ready:** Add Seybings to your phone's home screen and use it offline after opening it online once.

## 📸 Screenshots

These screenshots use fictional demo data.

![Seybings overview showing accounts, spending buckets, deposit reminders, goals, and recent activity](./public/screenshots/overview.png)

### Account-linked goal controls

![Expanded goal with account balances, due date, progress, and add or spend controls](./public/screenshots/goal-details.png)

### Accounts and spending buckets

![Accounts and linked spending bucket with balance, progress, and activity](./public/screenshots/accounts-and-buckets.png)

### Recurring deposit reminders

![Recurring deposit reminder setup and upcoming reminder](./public/screenshots/deposit-reminders.png)

## 🚀 Quick start

1. **Enter your real account balances.** Keep the default PBN account or add accounts for places where you keep money, such as GCash or cash. Use **Add money** to record the balance you have.
2. **Create goals and spending buckets.** Link each one to an account. Add funds from that account’s available money to set them aside.
3. **Record changes as they happen.** Add deposits, record spending, or transfer available money between accounts. Spending from a goal or bucket reduces both its set-aside amount and the linked account balance.
4. **Add dates and reminders if useful.** Goals and buckets can have due dates. Recurring deposit reminders can be linked to an account and an optional goal; record the deposit manually only after it arrives.
5. **Check histories and export a backup.** Accounts, goals, and buckets have their own activity histories. Use **Export** regularly and **Import** to restore a backup.

### How balances and totals work

Goals and buckets are allocations of account money, not extra money on top of the account balance. **Available** is the account balance minus the money already allocated or reserved. **Total Money** is based on the account balances; goals with **Include in Total Money** turned off are excluded from that total. Hiding amounts only hides figures on screen; it does not encrypt the data.

## ⚠️ Your data and backups

Seybings stores your tracker data in the browser on the device where you use it. It does not sync data between browsers or devices, and it does not connect to banks or move real money. If you install it on your home screen, it uses the same site data as that browser on that device.

Export a backup regularly, especially before changing devices or browsers. Import restores data from a backup file. Before removing the home-screen app, switching browsers or devices, or clearing site data/browser storage, export a backup. These actions may erase locally saved data, and it will not automatically move to the new browser or device.

Removing an account moves its balance, goal allocations, spending buckets, and deposit reminders to another remaining account. Removing the last account permanently deletes its balance and goal allocations, along with its spending buckets and deposit reminders; its historical activity stays in the activity list. Add a new account from **Money Locations** to continue tracking money.

## 📲 Install Seybings

Seybings is a web app that can be installed from its website; it is not an App Store or Google Play download. Open [Seybings](https://savings-jars-ten.vercel.app) on the device where you want to use it, then follow the instructions for that device.

When Seybings is not installed, the app shows an install suggestion and an **Install** button. Supported browsers such as Chrome on Android open their native install prompt after you tap it. On iPhone and iPad, the button shows the Safari Home Screen steps because iOS does not let websites open an install prompt directly. Browsers do not allow websites to force the install prompt on page load.

### 🍎 iPhone or iPad

1. Open the link above in **Safari** while connected to the internet.
2. Tap **Share** (the square with the up arrow).
3. Scroll through the share sheet and tap **Add to Home Screen**. If it is not visible, look under **Edit Actions**.
4. Confirm the name and tap **Add**.
5. Launch Seybings from the new icon on your Home Screen.

### 📱 Android

1. Open the link above in **Chrome** while connected to the internet.
2. Open Chrome’s **⋮** menu and tap **Install app** or **Add to Home screen** (the wording may vary).
3. Follow the prompt to install, then launch Seybings from your Home Screen or app list.

### 💻 Desktop

Open the link in **Chrome** or **Microsoft Edge**. Select the install icon in the address bar, or open the browser menu and choose **Install Seybings** (wording may vary by browser).

### 📴 Use offline

Open Seybings while online and let the page finish loading at least once before going offline. The app files are cached for offline use; your goals and account data are saved locally in that browser on that device and are not automatically synced elsewhere. Export a backup regularly, and do not clear the browser’s site data if you want to keep your saved information.

### 🔄 Update the installed app

Seybings is a web app, not an App Store or Google Play app. When a new version is published, connect the device to the internet and open Seybings from its home-screen icon; the app checks for and applies updates automatically. If it still looks out of date, open [Seybings in the browser](https://savings-jars-ten.vercel.app), wait for it to load, then close and reopen the home-screen app. Updating does not require reinstalling. Do not clear site data to troubleshoot updates, because that can delete locally saved tracker data.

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
