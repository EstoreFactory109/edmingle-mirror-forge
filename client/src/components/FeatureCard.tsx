
import { ReactNode } from 'react';

interface FeatureCardProps {
  icon: ReactNode;
  title: string;
  description: string;
  delay?: string;
}

const FeatureCard = ({ icon, title, description, delay = '0s' }: FeatureCardProps) => {
  return (
    <div 
      className="card p-6 animate-fade-in" 
      style={{ animationDelay: delay }}
    >
      <div className="rounded-full bg-pregnancy101-light p-4 w-16 h-16 flex items-center justify-center text-pregnancy101-primary mb-6">
        {icon}
      </div>
      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-gray-600">{description}</p>
    </div>
  );
};

export default FeatureCard;
