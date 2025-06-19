
import React from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Clock, Users, Star, Eye } from 'lucide-react';
import EnrollmentButton from './EnrollmentButton';

interface CourseCardProps {
  id: string;
  title: string;
  description: string;
  instructor: string;
  duration: string;
  studentsCount: number;
  rating?: number;
  price?: number;
  image?: string;
  category?: string;
  level?: string;
  isEnrolled?: boolean;
}

const CourseCard: React.FC<CourseCardProps> = ({
  id,
  title,
  description,
  instructor,
  duration,
  studentsCount,
  rating = 0,
  price = 0,
  image,
  category,
  level,
  isEnrolled = false
}) => {
  return (
    <Card className="h-full flex flex-col hover:shadow-lg transition-shadow duration-300">
      <CardHeader className="p-0">
        <div className="relative">
          <img
            src={image || "/placeholder.svg"}
            alt={title}
            className="w-full h-48 object-cover rounded-t-lg"
          />
          {category && (
            <Badge className="absolute top-3 left-3 bg-pregnancy101-primary text-white">
              {category}
            </Badge>
          )}
          {level && (
            <Badge variant="secondary" className="absolute top-3 right-3">
              {level}
            </Badge>
          )}
        </div>
      </CardHeader>
      
      <CardContent className="p-6 flex flex-col flex-1">
        <CardTitle className="text-xl font-bold mb-2 line-clamp-2">
          {title}
        </CardTitle>
        
        <p className="text-gray-600 mb-4 line-clamp-3 flex-1">
          {description}
        </p>
        
        <div className="space-y-3">
          <div className="text-sm text-gray-500">
            <span className="font-medium">Instructor:</span> {instructor}
          </div>
          
          <div className="flex items-center justify-between text-sm text-gray-500">
            <div className="flex items-center gap-1">
              <Clock className="h-4 w-4" />
              <span>{duration}</span>
            </div>
            <div className="flex items-center gap-1">
              <Users className="h-4 w-4" />
              <span>{studentsCount} students</span>
            </div>
            {rating > 0 && (
              <div className="flex items-center gap-1">
                <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                <span>{rating.toFixed(1)}</span>
              </div>
            )}
          </div>
          
          <div className="flex items-center justify-between pt-4 border-t">
            <div className="text-2xl font-bold text-pregnancy101-primary">
              {price > 0 ? `$${price}` : 'Free'}
            </div>
          </div>
          
          <div className="flex gap-2 pt-2">
            <Link to={`/course/${id}`} className="flex-1">
              <Button 
                variant="outline" 
                className="w-full border-pregnancy101-primary text-pregnancy101-primary hover:bg-pregnancy101-light"
              >
                <Eye className="h-4 w-4 mr-2" />
                View Details
              </Button>
            </Link>
            
            <div className="flex-1">
              <EnrollmentButton
                courseId={id}
                courseTitle={title}
                price={price}
                isEnrolled={isEnrolled}
                className="w-full"
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default CourseCard;
