# Sai Finance | IT645 Course Project

Sai Finance is a private loan-management application for a small lending business. It records customer accounts, collateral, monthly interest, flat-rate installments, payments, and settlements.

## Architecture

React and Tailwind provide the responsive interface. React Router handles navigation. The frontend calls the Node.js and Express REST API, which stores customer and transaction records in Cloud Firestore. Firestore is the project database in place of MongoDB and Mongoose. ImageKit is the third-party API for private collateral photo storage.

Firebase Authentication issues ID tokens for Google or email sign-in. Express verifies those tokens and checks the role stored in Firestore before providing access. A newly signed-in user receives a null role and cannot use business endpoints.

## Demonstration

1. Sign in with an approved account and add a synthetic customer.
2. Create a gold loan of ₹1,00,000 at 1.5% per month for 10 months. Verify the ₹11,500 flat EMI and upload a sample collateral photo.
3. Record the first EMI with ₹10,000 allocated to principal and ₹1,500 to interest.
4. Settle the remaining ₹90,000 principal for ₹85,000 on the same date. Verify the ₹5,000 write-off and cancellation of remaining installments.
5. Mark the collateral returned. Show the dues list and the approved account's access to loan history.
6. Demonstrate one rejected request without a token and one invalid input in Postman.

## Verification status

The production build and five loan-calculation regression tests passed. The browser loaded the sign-in page, and the session API returned “Sign-in required” without a token. The 25-request Postman collection covers HTTP methods, the working loan flow, and rejection cases. An authenticated live run, live ImageKit verification, and deployment remain to be recorded.

## Submission evidence to add

- Screenshot of the customer loan form and EMI preview using synthetic data.
- Screenshot of payment history after settlement and collateral return.
- Screenshots of a successful and unsuccessful Postman request.
- Working deployment URL and each member's actual contribution with relevant files.
