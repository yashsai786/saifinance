# Sai Finance

Loan management application for tracking customers, collateral, repayments, and settlements.

## Local setup

Run `npm install` and then `npm run dev`. Open the Vite URL shown in the terminal and select **Connection status** to check the Express API.

To run the production build locally, run `npm run build` followed by `npm start`, and open http://127.0.0.1:3001.

- `src/` contains the React frontend.
- `server/` contains the Express application.
- `GET /api/health` returns the API status.

The health endpoint can answer without contacting Firebase. Signing in and looking up roles requires Firebase configuration and server credentials.


## Firebase setup and account approval

Copy .env.example to .env for a fresh checkout and supply the Firebase Web App values. Set FIREBASE_PROJECT_ID and configure Application Default Credentials for the Express server. For local development, set FIREBASE_SERVICE_ACCOUNT_BASE64 to the Base64-encoded service-account JSON, or point GOOGLE_APPLICATION_CREDENTIALS at a service-account JSON stored outside the repository. Treat both the encoded value and JSON as secrets. On a supported host, prefer an attached service identity. Restart both processes after changing environment configuration. For a hosted Express instance set HOST=0.0.0.0 and use HTTPS.

In Firebase Authentication, enable Google and Email/Password and add localhost and the deployed app hostname to Authorized domains as needed. Create email/password users from the Firebase console. Publish firestore.rules to the intended project before storing business data. These rules deny all browser database access because Express is the database gateway.

After the first sign-in, a users/{uid} document is created with role null. To approve a known account, confirm its UID in Firebase Authentication, then change that exact document's role to the string admin or staff in Firestore. Refresh the app after approval. Set role back to null to revoke access. The backend checks the stored role for every protected request.

GET /api/session accepts a Firebase ID token in the Authorization bearer header. It returns 200 for approved users, 403 with role null for signed-in users without access, and 401 for missing or invalid tokens. GET /api/health stays public and returns only service status.



## Working flows and tests

Customers → Loans → Payments opens the loan ledger, fixed EMI schedule and settlement form. The Dues page lists due or overdue monthly interest and EMI amounts. Closed secured loans can record collateral return. Gold and silver loans accept a private JPEG or PNG up to 8 MB through the protected API. New uploads go to ImageKit, with only metadata in Firestore. Existing Firestore photos remain readable and move to ImageKit when replaced.

Run npm test for loan calculation regression tests and npm run build for the production bundle.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | /api/customers?search=&after= | Search and paginate customer names |
| POST | /api/customers | Add customer |
| PUT | /api/customers/:id | Update customer |
| GET, POST | /api/customers/:customerId/loans | List or create loans |
| GET, POST | /api/loans/:loanId/payments | Get dated balance and history, or post payment |
| GET, PUT, DELETE | /api/loans/:loanId/collateral-photo | Read, upload or remove collateral photo |
| PATCH | /api/loans/:loanId/collateral | Update collateral return status |
| GET | /api/reports/dues | List amounts due through today |

Set IMAGEKIT_URL_ENDPOINT and IMAGEKIT_PRIVATE_KEY in the server environment, then restart Express. The key needs ImageKit media read/write access. New photos are uploaded as private. Express fetches photos using a short-lived signed URL after checking access and streams the image to the browser.

## Postman demo

Import postman/sai-finance.postman_collection.json. Use a private Postman environment for idToken and unapprovedIdToken. Obtain fresh Firebase ID tokens from the Authorization header of your own signed-in browser's /api/session request in DevTools. Keep tokens out of screenshots and exports. Core workflow creates synthetic customer and loan records. Run ImageKit requests separately after selecting a local JPEG for the upload request. The authorization folder uses a signed-in account whose role is null.

## Deployment

The Dockerfile builds the React frontend and serves it from Express alongside the API. Supply the VITE_FIREBASE_* settings as build arguments. Set FIREBASE_PROJECT_ID, FIREBASE_SERVICE_ACCOUNT_BASE64 (or configure an attached Google service identity), IMAGEKIT_URL_ENDPOINT, and IMAGEKIT_PRIVATE_KEY as server runtime settings. The container listens on port 3001 by default. Configure HTTPS, add the deployment hostname to Firebase Authentication Authorized domains, and use /api/health for service checks.

## Dashboard, statements and staff access

The portfolio dashboard shows loan counts, accrued balances, collections and write-offs. Open Customer statement from a customer's loan list for per-loan balances and payment entries. The administrator can grant or revoke staff access from Manage access after users have signed in once. Administrator roles are managed in the Firebase console.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | /api/reports/portfolio | Current portfolio and collection totals |
| GET | /api/reports/customers/:customerId/statement | Per-loan balances and transactions |
| GET | /api/admin/users | List sign-ins and access roles, administrators only |
| PATCH | /api/admin/users/:uid | Grant staff with role staff or revoke with role null, administrators only |

Open View receipt on any saved payment to print it or save it as a PDF from the browser print dialog. The protected GET /api/loans/:loanId/payments/:paymentId endpoint reads the saved payment and customer name.

## Reverse a payment or import an existing loan

An administrator can open a loan's Payment history, choose Reverse payment, and record the reason. The original entry and its audit details remain visible. Balances and totals are recalculated using the remaining entries. Reverse a dependent later settlement first if the correction would change that settlement. If collateral is already recorded as returned, the app blocks reopening until the custody record is resolved.

For a loan that started before today, select Existing loan with an opening balance. Enter the snapshot date and interest already accrued and unpaid. For a fixed EMI loan, enter the number of fully paid EMIs. For other plans, enter the principal still unpaid. Payment history starts at the snapshot. The original loan date remains the anchor for future dues.

### Vercel

Import the repository as a Vite project. The root vercel.json serves the built React app, rewrites deep links to index.html, and directs /api requests to the Express function. Configure the Firebase and ImageKit environment variables in Vercel and redeploy after changes. Check a hard refresh on /customers and make sure /api/health returns JSON. The default Vercel Functions payload limits can reject collateral photos that work with the standalone server.

## Loan search and collateral gallery

The Customers screen searches all loans by customer name prefix, exact original loan amount, or both. Each customer's loan history can filter by amount and date taken. Active and closed loans appear in separate sections, newest loan date first in each section.

Open Collateral photos on a gold or silver loan to select and upload multiple images. Each red cross removes only that photo after confirmation. Existing primary photos appear in the gallery.

- GET /api/customers/loan-search accepts name and amountPaise query filters.
- GET and POST /api/loans/:loanId/collateral-photos list photos and append a photo.
- GET and DELETE /api/loans/:loanId/collateral-photos/:photoId fetch and remove a specific photo.
