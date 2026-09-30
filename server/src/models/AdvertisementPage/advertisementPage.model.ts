import { Model, model, Schema } from 'mongoose';

export type AdvertisementPageStatus = 'draft' | 'published' | 'archived';
export type AdvertisementBlockType = 'text' | 'button';

export interface IAdvertisementBlock {
    id: string;
    type: AdvertisementBlockType;
    eyebrow?: string;
    heading?: string;
    body?: string;
    label?: string;
    description?: string;
    meta?: string;
    href?: string;
    variant?: 'primary' | 'secondary' | 'quiet' | 'card';
}

export interface IAdvertisementPage {
    name: string;
    slug: string;
    status: AdvertisementPageStatus;
    logo_url?: string;
    logo_alt: string;
    background_color: string;
    surface_color: string;
    accent_color: string;
    text_color: string;
    muted_color: string;
    blocks: IAdvertisementBlock[];
    created_by: string;
    published_at?: Date | null;
    createdAt?: Date;
    updatedAt?: Date;
}

const BlockSchema = new Schema<IAdvertisementBlock>({
    id: { type: String, required: true, trim: true, maxLength: 80 },
    type: { type: String, required: true, enum: ['text', 'button'] },
    eyebrow: { type: String, default: '', maxLength: 120 },
    heading: { type: String, default: '', maxLength: 300 },
    body: { type: String, default: '', maxLength: 1200 },
    label: { type: String, default: '', maxLength: 120 },
    description: { type: String, default: '', maxLength: 500 },
    meta: { type: String, default: '', maxLength: 160 },
    href: { type: String, default: '', maxLength: 1000 },
    variant: { type: String, enum: ['primary', 'secondary', 'quiet', 'card'], default: 'primary' },
}, { _id: false });

const AdvertisementPageSchema = new Schema<IAdvertisementPage>({
    name: { type: String, required: true, trim: true, maxLength: 160 },
    slug: { type: String, required: true, unique: true, trim: true, maxLength: 120 },
    status: { type: String, required: true, enum: ['draft', 'published', 'archived'], default: 'draft' },
    logo_url: { type: String, default: '', maxLength: 1000 },
    logo_alt: { type: String, required: true, trim: true, maxLength: 160 },
    background_color: { type: String, required: true, default: '#EFE8DE', maxLength: 20 },
    surface_color: { type: String, required: true, default: '#FBF6F0', maxLength: 20 },
    accent_color: { type: String, required: true, default: '#2C5A1E', maxLength: 20 },
    text_color: { type: String, required: true, default: '#23201C', maxLength: 20 },
    muted_color: { type: String, required: true, default: '#6B645B', maxLength: 20 },
    blocks: { type: [BlockSchema], default: [] },
    created_by: { type: String, required: true },
    published_at: { type: Date, default: null },
}, { timestamps: true });

const AdvertisementPage: Model<IAdvertisementPage> = model<IAdvertisementPage>('AdvertisementPage', AdvertisementPageSchema);

export default AdvertisementPage;
