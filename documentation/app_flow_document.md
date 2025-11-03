# App Flow Document for Digital Invitation SaaS Application

## Onboarding and Sign-In/Sign-Up

When a new user discovers the application, they land first on a simple welcome page. This page briefly explains the service and offers buttons to sign in or sign up. If the user chooses to sign up, they are taken to a registration page where they enter an email address, create a password, and provide a display name. When they click the Create Account button, the frontend sends these details to the backend, which uses Supabase Auth to register the user. They then receive a confirmation email and are prompted to verify their address.

After email verification, the user returns to the sign-in page to enter their email and password. On successful authentication, Supabase issues a JSON Web Token (JWT) and the frontend stores it in secure local storage. To sign out, the user clicks a Sign Out link in the header, which clears the token and redirects them back to the welcome page. If a user forgets their password, they click a Forgot Password link on the sign-in page. They enter their email on the recovery page and receive a reset link. That link opens a reset page where they choose a new password. Once confirmed, they can sign in normally again.

## Main Dashboard or Home Page

Upon signing in, the user arrives at the main dashboard. The dashboard shows a top header with the application logo on the left and a user avatar with a sign-out menu on the right. Below the header, there is a navigation sidebar listing Invitations, Events, Payments, and Settings. The center panel welcomes the user by name and displays a summary of upcoming events, recent invitations, and payment status in simple cards. Each summary card shows a quick count and a View All link.

At the bottom of the sidebar, a toggle switch allows the user to choose a light or dark theme. From this dashboard, clicking on Invitations in the sidebar takes the user to their invitation list. Clicking Events shows upcoming event details, and clicking Payments leads to subscription and billing status. The Settings link opens personal and account settings. This structure makes it clear how to move to any part of the app.

## Detailed Feature Flows and Page Transitions

When the user clicks Invitations in the sidebar, they see a list page with all their invitations. Each invitation row displays the event name, status, and actions to View, Edit, or Delete. To create a new invitation, the user clicks a Create Invitation button at the top. They land on a form page where they enter details such as invitation title, event date, location, and custom message. When they submit, the backend creates the record via Drizzle ORM and returns to the invitation list.

If the user clicks View on an invitation, they reach a detail page showing the invitation preview and a shareable URL. On this page, they can copy the public link or send it via email. Guests who open that URL see a public invitation page without signing in. They view event details and can RSVP by providing their name and response. When they submit, the backend records their reply in the guests table.

Editing an invitation returns the user to the same form page but prefilled with existing data. After making changes, they submit and return to the detail view. Deleting an invitation prompts a confirmation modal. If they confirm, the invitation is removed and they return to the list view.

Under Events, the user sees a calendar view. Clicking any date shows a list of events scheduled for that day. The user can click an event to view or edit its settings in a page similar to the invitation form.

For Payments, the user lands on a subscription page that shows their current plan and billing cycle. If they are on a free plan, they see an Upgrade button. Clicking Upgrade opens a payment page where they select a plan tier and enter payment details. When they confirm, the frontend calls an Express.js payment endpoint, which uses the Xendit SDK to create an invoice. The user is then redirected to a Xendit payment page to complete the transaction. After payment success, Xendit sends a webhook to the backend, which updates the user’s subscription status. The frontend displays a success message and shows the new plan details.

## Settings and Account Management

In Settings, the user can update personal information such as their display name, email address, and profile picture. They click Edit Profile and see an editable form. When they save, the data is validated and then updated via the backend. They also find a Theme Preferences section where they toggle between light, dark, or system default themes. Clicking Save in each section returns them to the main settings page showing the updated values.

Notifications settings allow the user to choose email alerts for RSVPs, payment reminders, and new feature announcements. Each option has an on/off switch. After making changes, the user clicks Update Preferences and the backend saves the new notification settings.

If billing or subscription settings need adjustment, the user clicks Manage Subscription under Payments. They are taken to a page listing current billing details, next invoice date, and a Cancel Subscription link. When they cancel, a confirmation dialog appears. Confirming sends a request to the backend, which updates the subscription via the Xendit API and marks the plan as canceled. The user is then redirected back to the subscription page with a cancellation banner.

After any settings update, the user can click Dashboard in the sidebar to return to the home page.

## Error States and Alternate Paths

If a user tries to sign in with incorrect credentials, the sign-in page displays a clear error message above the form. If the user enters an invalid or expired password reset link, the reset page shows a notice and suggests requesting a new reset email. In the invitation creation and editing forms, leaving required fields blank or entering invalid dates triggers inline validation errors next to each field.

Network issues are detected by the frontend, which displays a banner saying "You are offline." When the connection returns, the banner disappears and the app retries failed requests automatically. If the user attempts to access the dashboard without a valid token, the backend returns an unauthorized response and the frontend redirects them to the sign-in page.

When a payment fails or is canceled on the Xendit page, the user sees a failure message on their subscription page and can retry payment. If a webhook from Xendit is invalid, the backend logs the error and retains the previous subscription state until a valid update arrives.

## Conclusion and Overall App Journey

From first visiting the welcome page to signing up, a user quickly gains access to a clear dashboard that brings together invitations, events, payments, and settings. They can easily create and share invitations, let guests RSVP, and manage event details. When they choose to upgrade, the payment process with Xendit is streamlined and secure. Throughout the experience, the user is guided by simple forms, clear validation messages, and consistent navigation. Day after day, they return to a familiar dashboard, update event details, track RSVPs, and control account preferences, all without confusion or dead ends.