import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, Users } from 'lucide-react';
import { createCheckoutUrl } from '@/utils/checkoutHelpers';
import { formatDescription } from '@/utils/formatUtils';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { toast } from 'sonner';
import { API_BASE_URL, API_ENDPOINTS } from '@/lib/api-config';

interface CourseCardProps {
  id: string;
  title: string;
  description: string;
  imageUrl?: string;
  price: number;
  duration?: number;
  enrollmentCount?: number;
  category?: string;
  instructorName?: string;
}

const HomeCourseCard: React.FC<CourseCardProps> = ({
  id,
  title,
  description,
  imageUrl,
  price,
  duration,
  enrollmentCount = 0,
  category = "General",
  instructorName = "Expert Instructor"
}) => {
  const navigate = useNavigate();
  const user = useSelector((state: RootState) => state.user.user);
  const [isLoading, setIsLoading] = useState(false);
  
  const defaultImage = "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80";
  
  
  const handleBuyNow = async () => {
    if (!user) {
      toast.error('Please login to purchase courses');
      navigate('/auth/login');
      return;
    }

    try {
      setIsLoading(true);
      
      // Check if course is free
      if (price === 0 || price === undefined || price === null) {
        // For free courses, create enrollment directly
        const response = await fetch(`${API_BASE_URL}${API_ENDPOINTS.enrollment.create}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          credentials: 'include',
          body: JSON.stringify({
            courseId: id
          })
        });

        if (!response.ok) {
          const errorData = await response.json();
          if (response.status === 409) {
            toast.info('You are already enrolled in this course');
            navigate('/student/courses');
            return;
          }
          throw new Error(errorData.message || 'Failed to enroll in course');
        }

        const result = await response.json();
        console.log('Enrollment created successfully:', result);
        
        toast.success(`Successfully enrolled in ${title}!`);
        navigate('/student/courses');
        return;
      }
      
      // For paid courses, proceed with checkout
      // Get course details from server API
      const response = await fetch(`${API_BASE_URL}/course/course-by-id/${id}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
        credentials: 'include'
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error Response:', errorText);
        throw new Error(`Failed to fetch course details: ${response.status} ${response.statusText}`);
      }

      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const responseText = await response.text();
        console.error('Non-JSON response received:', responseText);
        throw new Error('Server returned non-JSON response');
      }

      const courseData = await response.json();
      
      // For now, we'll skip pricing_plan_id since it's optional
      // You might want to add a pricing plans API endpoint later
    
      const checkoutUrl = createCheckoutUrl({
        amount: price,
        title: title,
        email: user.email,
        phone: user.phone || '+919999999999',
        courseId: id
        // pricingPlanId: undefined (optional)
      });
      
      navigate(checkoutUrl);
    } catch (error) {
      console.error('Error getting course data:', error);
      toast.error(error instanceof Error ? error.message : 'Failed to initiate purchase');
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleViewDetails = () => {
    navigate(`/course/${id}`);
  };
  
  return (
    <Card className="h-full hover:shadow-lg transition-shadow duration-300 overflow-hidden group">
      <div className="aspect-video overflow-hidden bg-gray-100">
        <img 
          src={imageUrl || defaultImage} 
          alt={title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={(e) => {
            console.error(`Image failed to load for course: ${title}`, {
              imageUrl: imageUrl || defaultImage,
              error: e
            });
          }}
        />
      </div>
      
      <CardHeader>
        <div className="flex items-center justify-between mb-2">
          {(price === 0 || price === undefined || price === null) && <Badge className="bg-green-500 text-white">FREE</Badge>}
        </div>
        
        <CardTitle className="text-xl line-clamp-2">{title}</CardTitle>
        <CardDescription className="line-clamp-3 mt-2 whitespace-pre-line">
          {formatDescription(description) || "Explore this comprehensive course designed to enhance your skills and knowledge."}
        </CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-3">
        <div className="flex items-center text-sm text-gray-600">
          <span className="font-medium">{instructorName}</span>
        </div>
        
        <div className="flex items-center justify-between text-sm text-gray-600">
          {duration && (
            <div className="flex items-center gap-1">
              <Clock className="w-4 h-4" />
              <span>{duration} hours</span>
            </div>
          )}
          <div className="flex items-center gap-1">
            <Users className="w-4 h-4" />
            <span>{enrollmentCount} enrolled</span>
          </div>
        </div>
        
        <div className="pt-2">
          <div className="text-2xl font-bold text-primary">
            {price === 0 || price === undefined || price === null ? 'Free' : `₹${price.toLocaleString('en-IN')}`}
          </div>
        </div>
      </CardContent>
      
      <CardFooter className="gap-2">
        <Button 
          className="flex-1" 
          variant="outline"
          onClick={handleViewDetails}
        >
          View Details
        </Button>
        <Button 
          className="flex-1 transition-colors duration-200"
          style={{ backgroundColor: '#eaa351', color: 'white' }}
          onMouseEnter={(e) => (e.target as HTMLButtonElement).style.backgroundColor = '#d4943f'}
          onMouseLeave={(e) => (e.target as HTMLButtonElement).style.backgroundColor = '#eaa351'}
          onClick={handleBuyNow}
          disabled={isLoading}
        >
          {isLoading ? 'Loading...' : (price === 0 || price === undefined || price === null ? 'Enroll Now' : 'Buy Now')}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default HomeCourseCard;
