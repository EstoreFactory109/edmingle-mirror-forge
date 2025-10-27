// Quick test setup script
console.log(`
====================================
🚀 PAYMENT TESTING QUICK START
====================================

Follow these steps to test the payment integration:

1️⃣ CREATE ENVIRONMENT FILES
   
   Create 'client/.env':
   -------------------
   VITE_API_BASE_URL=http://localhost:3000
   VITE_RAZORPAY_KEY_ID=rzp_test_YOUR_KEY_HERE
   
   Create 'server/.env':
   -------------------
   PORT=3000
   NODE_ENV=development
   MONGODB_URI=mongodb://localhost:27017/edmingle
   CLIENT_BASE_URI=http://localhost:5173
   RAZORPAY_KEY_ID=rzp_test_YOUR_KEY_HERE
   RAZORPAY_KEY_SECRET=YOUR_SECRET_HERE

2️⃣ GET RAZORPAY TEST KEYS
   
   a) Go to: https://dashboard.razorpay.com/signup
   b) Sign up (it's free)
   c) Go to Settings → API Keys
   d) Generate test keys
   e) Copy them to your .env files

3️⃣ INSTALL & RUN
   
   Terminal 1:
   ----------
   cd server
   pnpm install
   npm run dev
   
   Terminal 2:
   ----------
   cd client
   npm install
   npm run dev

4️⃣ TEST THE PAYMENT
   
   a) Open http://localhost:5173
   b) Sign up as a student
   c) Find a paid course
   d) Click "Enroll Now"
   e) Use test card: 4111 1111 1111 1111
   f) Any expiry/CVV will work

5️⃣ TEST CARDS
   
   Success: 4111 1111 1111 1111
   Failure: 4000 0000 0000 0002
   
====================================

Need the full guide? Check TEST_PAYMENT_GUIDE.md
`);
