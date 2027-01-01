# Budget Tracker

A robust and privacy-centric mobile application designed to empower users with full control over their personal finances. Built with **TypeScript** and **React Native**, this project focuses on local-first data integrity, automated recurring transaction management, and high-level security.

## Overview
Budget Tracker is more than just a ledger; it is a financial companion that helps users plan future purchases, monitor spending trends, and stay within their means through intelligent budget threshold alerts. By leveraging **SQLite** for local storage, all sensitive financial data remains strictly on the device, ensuring maximum privacy.

## Key Features
*   **Transaction Lifecycle Management**: Seamlessly add, delete, and categorize income and expenses.
*   **Recurring Automation**: Intelligent logic to automatically handle monthly income and expenses based on user-defined dates.
*   **Planned Purchases & Reminders**: A dedicated system to track future acquisitions with swipe-to-buy functionality that automatically converts plans into expense entries.
*   **Savings Goals**: Set a target amount and an optional target date, and see your progress and how much a month you need to save to get there. Expenses in a savings category, such as Savings & Investments, can count towards a goal.
*   **CSV Import**: Bring in transactions from a bank statement or spreadsheet exported as CSV, with possible duplicates left out and a one-tap undo.
*   **Security Suite**: Dual-layer protection featuring biometric authentication (FaceID/Fingerprint) and a secure 4-digit passcode fallback.
*   **Visual Analytics**: Real-time spending trend graphs to help identify financial patterns over weekly, monthly, or all-time scales.
*   **Smart Notifications**: Automated alerts for recurring transaction due dates and budget threshold warnings.

## Technologies Used

| Technology | Purpose |
| :--- | :--- |
| **React Native** | Cross-platform mobile framework |
| **Expo** | Development platform and SDK |
| **TypeScript** | Type-safe application logic |
| **SQLite** | Local relational database management |
| **Expo SecureStore** | Encrypted storage for authentication data |
| **Victory Native** | Data visualization and charting |
| **Expo Notifications** | Local push notification management |

## Getting Started

### Prerequisites
*   Node.js (LTS version recommended)
*   npm or yarn
*   Expo Go app on your mobile device or an emulator (Android Studio / Xcode)

### Installation
1.  **Clone the Repository**:
    ```bash
    git clone https://github.com/KingSlayer-double07/budget_tracker.git
    cd budget_tracker
    ```

2.  **Install Dependencies**:
    ```bash
    npm install
    ```

3.  **Start the Development Server**:
    ```bash
    npx expo start
    ```

4.  **Launch the App**:
    *   Scan the QR code with your phone (using Expo Go).
    *   Press `a` for Android emulator or `i` for iOS simulator.

## Usage Guide

### Dashboard
The main screen provides a high-level summary of your financial health, displaying Total Income, Total Expenses, and your current Net Balance. From here, you can quickly navigate to specific management modules.

### Managing Finances
*   **Income/Expenses**: Enter the source/item name and amount. Toggle the "Recurring" switch to set a specific day of the month for automated logging.
*   **Planned Purchases**: Track items you intend to buy. When you finally make the purchase, swipe the item in the list to "Mark as Bought," which automatically logs it as an expense and updates your balance.

### Savings Goals
*   Open the **Goals** tab and tap **+** to create a goal with a name, a target amount, an optional target date, and anything you've already saved towards it.
*   Each goal shows how much you've saved, how much is left and, with a target date, how much a month you need to save to reach it on time. The dashboard shows your first three goals.
*   **Linking expenses**: When you add an expense in a savings category (any category with "saving" or "invest" in its name, such as Savings & Investments), a **Savings goal** picker appears. Choose a goal and the expense counts towards it. Repeating expenses count each month they're recorded. Linked expenses are tagged with their goal in the expense list, and you can change the goal by editing the expense.
*   **Adding money by hand**: On a goal's screen, use **Add Money** for savings that didn't go through your expenses (for example, money that was already in a savings account), or **Withdraw** when you take money out. These change the goal only, not your income or expenses. Swipe an entry in the goal's history to remove it.
*   Deleting a goal keeps the expenses that were linked to it; they just stop counting towards a goal.

### Importing from CSV
*   In **Settings**, tap **Import from CSV** and choose the file. Most banks let you download a statement as CSV from internet banking or their app.
*   The app finds the header row (skipping account details at the top of a statement) and guesses which columns hold the date, the description and the amounts. It handles separate debit and credit columns or a single amount column (negative amounts, a DR/CR column, or all spending), amounts like `₦12,500.00`, `(1,200)` or `5,000 DR`, and dates like `05/11/2026`, `2026-11-05` or `05-Nov-2026`. Check the choices on screen and change any that are wrong.
*   Every row is listed before anything is added. Rows that match an entry you've already recorded (same date, amount and type) are left out as possible duplicates. Tap any row to leave it out or put it back. Rows that can't be imported, such as future dates or rows without an amount, are listed with the reason.
*   Imported expenses get the category you last used for an expense with the same name, or a category you choose for the rest.
*   To take an import back out, tap **Undo** after importing, or **Undo last import** in Settings. This removes everything that import added.

### Security & Settings
Navigate to the Settings gear on the dashboard to:
*   Enable/Disable Biometric Security.
*   Configure a 4-digit Passcode.
*   Set a **Budget Threshold**. The app will notify you once your total monthly expenses reach this specified limit.

## Continuous Integration & Deployment
GitHub Actions (`.github/workflows/ci.yml`) runs the type check and tests on every pull request and push. Each push to `main` that passes is then shipped to the Android **production** channel on EAS:
*   The app's runtime version is a **fingerprint** of its native side (native modules, plugins and app config).
*   If no production build has the current fingerprint, the native side changed, so CI starts a new `eas build`. Download and install the APK from expo.dev once it finishes.
*   Otherwise CI publishes an `eas update`, which phones running that build download the next time the app starts.

**Setup:** create an access token on expo.dev (Account settings → Access tokens) and add it to the GitHub repository as an Actions secret named `EXPO_TOKEN`. The Android signing keystore must already be stored on EAS, as CI can't create one; running `eas build -p android` once on your own computer sets that up. Deploys can also be started by hand from the Actions tab (**CI** → **Run workflow**).

## Contributing
Contributions make the open-source community an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

*   Fork the Project.
*   Create your Feature Branch (`git checkout -b feature/AmazingFeature`).
*   Commit your Changes (`git commit -m 'Add some AmazingFeature'`).
*   Push to the Branch (`git push origin feature/AmazingFeature`).
*   Open a Pull Request.

## Author
**[Favour Akande/KingSlayer]**
Software Engineer & Mobile App Developer

*   **GitHub**: [KingSlayer-double07](https://github.com/KingSlayer-double07)
*   **LinkedIn**: [favourakande](https://www.linkedin.com/in/favourakande/)
*   **Twitter/X**: [favourdslayer](https://x.com/favourdslayer)
*   **Email**: favourakande1@gmail.com

---

![React Native](https://img.shields.io/badge/React_Native-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Expo](https://img.shields.io/badge/expo-1C1E24?style=for-the-badge&logo=expo&logoColor=D04A37)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-07405E?style=for-the-badge&logo=sqlite&logoColor=white)

[![Readme was generated by Dokugen](https://img.shields.io/badge/Readme%20was%20generated%20by-Dokugen-brightgreen)](https://www.npmjs.com/package/dokugen)