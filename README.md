# VaultVote - Secure Online Voting Demo

VaultVote is a browser-based online voting system demo built with HTML, CSS, and JavaScript. It simulates a secure election workflow with voter registration, OTP verification, login authentication, candidate selection, vote confirmation, receipt generation, live results, and a simple blockchain-style audit trail.

This project runs completely in the browser and stores demo data in `localStorage`.

## Features

- Landing page with live registered voter and vote counters
- Multi-step voter registration
- Voter ID, email, and password validation
- Password strength indicator
- Demo OTP verification through an on-screen toast message
- Login with CAPTCHA security check
- Failed login attempt tracking with temporary lockout
- One-voter-one-vote protection
- Candidate selection and final confirmation modal
- Vote receipt with timestamp and vote hash
- Live election results with vote percentages
- Blockchain-style audit log for recorded votes
- Responsive UI styled with custom CSS

## Tech Stack

- HTML5
- CSS3
- Vanilla JavaScript
- Browser `localStorage`
- Google Fonts

No backend, database server, or build tool is required.

## Project Structure

```text
MINI PROJECT/
+-- index.html    # Page markup and app screens
+-- styles.css    # Styling, layout, animations, and responsive design
+-- script.js     # App logic, validation, voting flow, storage, and results
+-- README.md     # Project documentation
```

## How to Run

1. Open the project folder.
2. Double-click `index.html`.
3. The app will open in your browser.

You can also open it manually from a browser with:

```text
C:\Users\Vikram\Desktop\MINI PROJECT\index.html
```

## Demo Login

When the app starts for the first time, it automatically creates a demo voter:

```text
Voter ID: VTR-2025-DEMO1
Password: Demo@1234
```

After logging in, solve the CAPTCHA shown on the login form, select one candidate, and cast the vote.

## Registration Flow

To register a new voter:

1. Click `New Voter? Register`.
2. Enter a full name, voter ID, and email address.
3. Use a voter ID in this format:

```text
VTR-2025-XXXXX
```

Example:

```text
VTR-2025-AB123
```

4. Create and confirm a password.
5. Accept the terms checkbox.
6. Enter the OTP shown in the toast notification.
7. Log in with the new voter account.

Note: OTP delivery is simulated. The OTP appears on screen instead of being sent through email.

## Voting Flow

1. Log in with a registered voter account.
2. Select one candidate from the ballot.
3. Confirm the vote in the confirmation modal.
4. View the generated vote receipt.
5. Open the live results page to see updated totals and audit entries.

Each voter can cast only one vote. After a voter has voted, future login attempts redirect to the results page.

## Data Storage

The app stores all demo data in the browser using these `localStorage` keys:

- `vv_voters` - registered voters
- `vv_votes` - recorded votes by voter ID
- `vv_audit` - vote audit trail
- `vv_vcount` - vote totals by candidate

To reset the app, clear the browser's site data or remove these keys from DevTools.

## Important Security Note

This is a frontend demonstration project. It uses simulated hashing, OTP, encryption labels, and blockchain-style audit logging for educational purposes only.

For a real voting system, you would need a secure backend, real authentication, server-side validation, encrypted transport, protected databases, audited cryptography, identity verification, tamper-resistant infrastructure, and legal/election compliance controls.

## Future Improvements

- Add a backend API and real database
- Send OTP through email or SMS
- Use proper password hashing on the server
- Add admin election management
- Export results as PDF or CSV
- Add test coverage for validation and vote-recording logic
- Improve accessibility and keyboard navigation
