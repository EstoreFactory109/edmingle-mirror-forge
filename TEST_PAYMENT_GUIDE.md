# Payment Testing Guide

## Quick Setup for Testing

### 1. Create Environment Files

**Create `client/.env`:**
```env
VITE_API_BASE_URL=http://localhost:3000
VITE_RAZORPAY_KEY_ID=rzp_test_YOUR_KEY_HERE
```

**Create `server/.env`:**
```env
PORT=3000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/edmingle
CLIENT_BASE_URI=http://localhost:5173
RAZORPAY_KEY_ID=rzp_test_YOUR_KEY_HERE
RAZORPAY_KEY_SECRET=YOUR_SECRET_HERE
```

### 2. Get Razorpay Test Credentials

1. Go to [https://dashboard.razorpay.com/signup](https://dashboard.razorpay.com/signup)
2. Sign up for a free account
3. After login, you'll be in TEST mode by default
4. Go to **Settings → API Keys**
5. Generate test API keys
6. Copy the Key ID and Secret

### 3. Install Dependencies

Open two terminals:

**Terminal 1 - Server:**
```bash
cd server
pnpm install
```

**Terminal 2 - Client:**
```bash
cd client
npm install
```

### 4. Start Both Applications

**Terminal 1 - Start Server:**
```bash
cd server
npm run dev
```

**Terminal 2 - Start Client:**
```bash
cd client
npm run dev
```

### 5. Test the Payment Flow

1. **Open Browser**: Go to http://localhost:5173

2. **Create Test Student Account**:
   - Click "Sign Up"
   - Fill in the form
   - Complete mandatory info

3. **Find a Paid Course**:
   - Go to Courses page
   - Look for any course with a price

4. **Test Enrollment**:
   - Click "Enroll Now" on a paid course
   - You'll be redirected to checkout page

5. **Test Payment**:
   - Click "Pay ₹[amount]" button
   - Razorpay checkout will open

6. **Use Test Card Details**:
   ```
   Card Number: 4111 1111 1111 1111
   Expiry: Any future date (e.g., 12/25)
   CVV: Any 3 digits (e.g., 123)
   Name: Test User
   ```

7. **Complete Payment**:
   - Click "Pay" in Razorpay
   - You'll see success page with confetti!

## Test Scenarios

### ✅ Successful Payment
Use the test card above

### ❌ Failed Payment
Use card: 4000 0000 0000 0002

### 🔄 Testing Different Amounts
1. Create courses with different prices
2. Test with ₹0 (free courses)
3. Test with various amounts

## Troubleshooting

### "Failed to load Razorpay SDK"
- Check internet connection
- Disable ad blockers
- Check browser console for errors

### "Cannot POST /api/payments/razorpay/order"
- Ensure server is running on port 3000
- Check server terminal for errors
- Verify MongoDB is running

### "Invalid API Key"
- Double-check your Razorpay keys
- Ensure you're using TEST keys, not LIVE
- Keys should start with "rzp_test_"

### Payment Not Showing in Database
1. Check MongoDB connection
2. Look for enrollments collection
3. Check payments collection

## Quick Database Check

If you have MongoDB Compass:
1. Connect to your database
2. Check these collections:
   - `enrollments` - Should have pending enrollment
   - `payments` - Should have payment record after success

## Console Commands for Testing

**Check if payment route exists:**
```bash
curl http://localhost:3000/api/payments/razorpay/order -X POST -H "Content-Type: application/json" -d "{\"enrollment_id\":\"test\"}"
```

**Check server health:**
```bash
curl http://localhost:3000/api/health
```

## Need Help?

1. Check browser console (F12) for client errors
2. Check server terminal for backend errors
3. Verify all environment variables are set
4. Ensure MongoDB is running
