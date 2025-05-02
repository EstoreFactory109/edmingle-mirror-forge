
import { Button } from '@/components/ui/button';

interface CourseCardProps {
  title: string;
  instructor: string;
  description: string;
  image: string;
  rating: number;
  students: number;
  price: number;
  originalPrice?: number;
  level: string;
  duration: string;
}

const CourseCard = ({ 
  title,
  instructor,
  description,
  image,
  rating,
  students,
  price,
  originalPrice,
  level,
  duration
}: CourseCardProps) => {
  return (
    <div className="card flex flex-col h-full">
      <div className="relative">
        <img 
          src={image} 
          alt={title} 
          className="w-full h-48 object-cover"
        />
        <div className="absolute top-2 right-2 bg-edmingle-primary text-white text-sm font-medium py-1 px-2 rounded">
          {level}
        </div>
      </div>
      
      <div className="p-6 flex flex-col flex-grow">
        <h3 className="text-xl font-semibold mb-2">{title}</h3>
        <p className="text-sm text-gray-500 mb-2">By {instructor}</p>
        <p className="text-gray-600 mb-4 flex-grow">{description}</p>
        
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center">
            <div className="flex">
              {[...Array(Math.floor(rating))].map((_, i) => (
                <span key={i} className="text-yellow-400">★</span>
              ))}
              {rating % 1 > 0 && <span className="text-yellow-400">½</span>}
              {[...Array(5 - Math.ceil(rating))].map((_, i) => (
                <span key={i} className="text-gray-300">★</span>
              ))}
            </div>
            <span className="ml-2 text-sm text-gray-600">({students} students)</span>
          </div>
          <span className="text-sm text-gray-600">{duration}</span>
        </div>
        
        <div className="flex items-center justify-between mt-auto">
          <div className="flex items-center">
            {originalPrice && (
              <span className="text-gray-400 line-through mr-2">${originalPrice}</span>
            )}
            <span className="text-lg font-bold">${price}</span>
          </div>
          <Button className="bg-edmingle-primary hover:bg-edmingle-dark">Enroll Now</Button>
        </div>
      </div>
    </div>
  );
};

export default CourseCard;
