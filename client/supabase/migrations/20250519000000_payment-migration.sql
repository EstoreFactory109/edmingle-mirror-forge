-- Ensure payments table exists with the correct structure
CREATE TABLE IF NOT EXISTS public.payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    amount DECIMAL(10, 2) NOT NULL,
    status VARCHAR(20) NOT NULL,
    payment_method VARCHAR(50) NOT NULL,
    payment_id VARCHAR(255),
    order_id VARCHAR(255),
    signature VARCHAR(255),
    student_id UUID REFERENCES public.profiles(id),
    enrollment_id UUID REFERENCES public.enrollments(id),
    batch_id UUID REFERENCES public.batches(id),
    pricing_plan_id UUID REFERENCES public.pricing_plans(id),
    course_id UUID REFERENCES public.courses(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Add index for faster queries
CREATE INDEX IF NOT EXISTS idx_payments_student_id ON public.payments(student_id);
CREATE INDEX IF NOT EXISTS idx_payments_enrollment_id ON public.payments(enrollment_id);
CREATE INDEX IF NOT EXISTS idx_payments_created_at ON public.payments(created_at);

-- Ensure enrollments table has the necessary payment fields
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) DEFAULT 'pending';
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS payment_id VARCHAR(255);
ALTER TABLE public.enrollments ADD COLUMN IF NOT EXISTS payment_intent_id VARCHAR(255);
