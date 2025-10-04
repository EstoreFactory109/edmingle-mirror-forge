# Payment Integration Setup Guide

This guide will help you set up the Razorpay payment integration for the EdMingle LMS application.

## Prerequisites

1. Razorpay Account
   - Sign up at [https://razorpay.com](https://razorpay.com)
   - Get your API keys from the Razorpay Dashboard

2. Environment Variables Setup

### Client Environment Variables (client/.env)
```env
# API Configuration
VITE_API_BASE_URL=http://localhost:3000

# Razorpay Configuration (Public Key)
VITE_RAZORPAY_KEY_ID=your_razorpay_key_id_here
```

### Server Environment Variables (server/.env)
```env
# Server Configuration
PORT=3000
NODE_ENV=development

# Database Configuration
MONGODB_URI=your_mongodb_connection_string

# Client Configuration
CLIENT_BASE_URI=http://localhost:8080

# Razorpay Configuration
RAZORPAY_KEY_ID=your_razorpay_key_id_here
RAZORPAY_KEY_SECRET=your_razorpay_key_secret_here
```

## Installation Steps

### 1. Install Dependencies

#### Client Dependencies
```bash
cd client
npm install axios canvas-confetti
```

#### Server Dependencies
```bash
cd server
npm install razorpay
```

### 2. Database Setup

Make sure your MongoDB database has the following collections:
- `payments` - Stores payment records
- `payment_transactions` - Stores transaction history
- `pricing_plans` - Stores course pricing plans
- `enrollments` - Stores student enrollments

### 3. Testing the Payment Flow

1. Start the server:
```bash
cd server
npm run dev
```

2. Start the client:
```bash
cd client
npm run dev
```

3. Test the payment flow:
   - Sign up/Login as a student
   - Browse courses
   - Click "Enroll Now" on a paid course
   - You'll be redirected to the checkout page
   - Complete the payment using Razorpay test cards
   - On successful payment, you'll be redirected to the success page

## Test Card Details (for Razorpay Test Mode)

- **Card Number:** 4111 1111 1111 1111
- **Expiry:** Any future date
- **CVV:** Any 3 digits
- **Name:** Any name

## Payment Flow Overview

1. **Student clicks "Enroll Now"** → Creates pending enrollment
2. **Redirected to Checkout Page** → Shows order summary
3. **Student clicks "Pay"** → Server creates Razorpay order
4. **Razorpay Checkout opens** → Student enters payment details
5. **Payment processed** → Server verifies payment signature
6. **Success page** → Enrollment marked as active

## Troubleshooting

### Common Issues:

1. **"Failed to load Razorpay SDK"**
   - Check internet connection
   - Disable ad blockers
   - Ensure HTTPS in production

2. **"Invalid signature" error**
   - Verify RAZORPAY_KEY_SECRET is correct
   - Ensure both server and client use the same RAZORPAY_KEY_ID

3. **Payment not reflecting in database**
   - Check MongoDB connection
   - Verify payment model schemas
   - Check server logs for errors

## Security Notes

1. Never expose `RAZORPAY_KEY_SECRET` on the client side
2. Always verify payment signature on the server
3. Use HTTPS in production
4. Implement proper error logging
5. Add rate limiting to payment endpoints

## Support

For Razorpay-specific issues:
- Documentation: [https://razorpay.com/docs/](https://razorpay.com/docs/)
- Support: [https://razorpay.com/support/](https://razorpay.com/support/)

For application-specific issues:
- Check server logs in `server/logs/`
- Review browser console for client-side errors
- Ensure all environment variables are set correctly
