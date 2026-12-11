# XperCBTPrep

A full-stack Computer-Based Test (CBT) preparation web application designed to help students prepare for Nigerian UTME/JAMB examinations under realistic exam conditions.

**Live Application:** [xpercbtprep.vercel.app](https://xpercbtprep.vercel.app)

---

## Overview

Many students preparing for national computer-based exams lack access to fast, mobile-friendly practice tools that mirror actual testing environments. **XperCBTPrep** solves this by providing a lightweight, low-latency exam simulator with subject-specific question banks, real-time countdown timers, an interactive scientific calculator, user authentication, payment verification, and an integrated AI tutor for step-by-step explanations.

## Key Features

* **Realistic Exam Simulation:** Customizable countdown timers, question navigation grids, and automatic submission upon time expiration.
* **Subject-Filtered Question Banks:** Dynamic question fetching and instant grading across multiple UTME subjects (`api/questions.js`).
* **Integrated AI Tutor:** Serverless API endpoint (`api/ai-tutor.js`) that generates clear, step-by-step explanations for past exam questions.
* **Authentication, Payments & Admin Controls:** Dedicated backend endpoints for user authentication (`api/auth.js`), payment verification (`api/verify-payment.js`), administrative management (`api/admin.js`), and shared security utilities (`api/_lib/security.js`).
* **Built-in Scientific Calculator & Math Rendering:** Interactive on-screen calculator and clean mathematical formatting alongside selective text-selection controls so users can copy explanations without disrupting the interface.

## Tech Stack

* **Frontend:** Vanilla JavaScript (ES6+), HTML5, Tailwind CSS
* **Backend / Serverless:** Node.js Serverless Functions (Vercel)
* **Deployment & Routing:** Vercel (`vercel.json`)

## Project Structure

```text
├── api/
│   ├── _lib/
│   │   └── security.js       # Shared security, validation, and helper middleware
│   ├── admin.js              # Administrative management endpoints
│   ├── ai-tutor.js           # AI-powered step-by-step question explanation handler
│   ├── auth.js               # User authentication and session handling
│   ├── questions.js          # Subject-filtered UTME/JAMB question bank API
│   └── verify-payment.js     # Subscription/payment verification endpoint
├── public/
│   └── index.html            # Main CBT frontend application, calculator, and UI logic
├── vercel.json               # Vercel deployment and routing configuration
└── README.md                 # Project documentation
