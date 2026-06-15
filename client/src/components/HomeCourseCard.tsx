import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, Users } from 'lucide-react';
import { formatDescription } from '@/utils/formatUtils';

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
  freeTrial?: boolean;
  isLoggedIn?: boolean;
  // True if the logged-in user already has an enrollment for this course
  // (i.e. has already taken the free trial, or purchased it).
  hasTrialOrEnrollment?: boolean;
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
  instructorName = "Expert Instructor",
  freeTrial = false,
  isLoggedIn = false,
  hasTrialOrEnrollment = false
}) => {
  const navigate = useNavigate();

  // Button label:
  // - Free-trial course + (not logged in OR hasn't taken the trial yet) → offer the trial.
  // - Free-trial course + already took the trial/enrolled → show Buy Now.
  // - Otherwise → Enroll Now (free) / Buy Now (paid). All navigate to the course page.
  const isFreePrice = price === 0 || price === undefined || price === null;
  let buttonLabel: string;
  if (freeTrial && (!isLoggedIn || !hasTrialOrEnrollment)) {
    buttonLabel = 'Start 7-day Free Trial';
  } else if (freeTrial && hasTrialOrEnrollment) {
    buttonLabel = 'Buy Now';
  } else {
    buttonLabel = isFreePrice ? 'Enroll Now' : 'Buy Now';
  }
  
  const defaultImage = "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80";
  
  const handleButtonClick = () => {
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
      
      <CardFooter>
        <Button 
          className="w-full transition-colors duration-200"
          style={{ backgroundColor: '#eaa351', color: 'white' }}
          onMouseEnter={(e) => (e.target as HTMLButtonElement).style.backgroundColor = '#d4943f'}
          onMouseLeave={(e) => (e.target as HTMLButtonElement).style.backgroundColor = '#eaa351'}
          onClick={handleButtonClick}
        >
          {buttonLabel}
        </Button>
      </CardFooter>
    </Card>
  );
};

export default HomeCourseCard;
