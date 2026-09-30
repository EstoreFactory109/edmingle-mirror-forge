import { Request, Response } from 'express';
import asyncHandler from '@/utils/asynchandler';
import asyncResponse from '@/utils/asyncResponse';
import asyncError from '@/utils/asyncError';
import AdvertisementPage, { IAdvertisementBlock } from '@/models/AdvertisementPage/advertisementPage.model';

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function cleanBlocks(value: unknown): IAdvertisementBlock[] | null {
    if (!Array.isArray(value) || value.length === 0 || value.length > 100) return null;
    const blocks: IAdvertisementBlock[] = [];
    for (const raw of value as any[]) {
        if (!raw || (raw.type !== 'text' && raw.type !== 'button')) return null;
        const block = {
            id: String(raw.id || `block-${blocks.length + 1}`).trim(),
            type: raw.type,
            eyebrow: String(raw.eyebrow || '').trim(),
            heading: String(raw.heading || '').trim(),
            body: String(raw.body || '').trim(),
            label: String(raw.label || '').trim(),
            description: String(raw.description || '').trim(),
            meta: String(raw.meta || '').trim(),
            href: String(raw.href || '').trim(),
            variant: raw.variant === 'secondary' || raw.variant === 'quiet' || raw.variant === 'card' ? raw.variant : 'primary',
        } as IAdvertisementBlock;
        if (!block.id || block.id.length > 80) return null;
        if (block.type === 'text' && !block.heading && !block.body && !block.eyebrow) return null;
        if (block.type === 'button' && (!block.label || !block.href)) return null;
        if (block.href && !/^(https?:\/\/|mailto:|tel:|\/)/i.test(block.href)) return null;
        blocks.push(block);
    }
    return blocks;
}

function validateInput(body: any) {
    const name = String(body.name || '').trim();
    const slug = String(body.slug || '').trim().toLowerCase();
    const logoAlt = String(body.logo_alt || '').trim();
    const blocks = cleanBlocks(body.blocks);
    const colors = ['background_color', 'surface_color', 'accent_color', 'text_color', 'muted_color'];
    if (!name || name.length > 160) return { error: 'A page name is required.' };
    if (!SLUG.test(slug)) return { error: 'Slug must use lowercase letters, numbers, and hyphens.' };
    if (!logoAlt || logoAlt.length > 160) return { error: 'Logo alt text is required.' };
    if (!blocks) return { error: 'Add at least one valid text or button block.' };
    for (const key of colors) if (!HEX_COLOR.test(String(body[key] || ''))) return { error: `${key} must be a six-digit hex color.` };
    return { value: { name, slug, logo_url: String(body.logo_url || '').trim(), logo_alt: logoAlt, ...Object.fromEntries(colors.map((key) => [key, body[key]])), blocks } };
}

class AdvertisementPageController {
    list = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const pages = await AdvertisementPage.find({ status: { $ne: 'archived' } }).sort({ updatedAt: -1 }).lean();
        return res.status(200).json(new asyncResponse(200, 'Advertisement pages fetched', { pages }));
    });

    get = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const page = await AdvertisementPage.findById(req.params.id).lean();
        if (!page) return res.status(404).json(new asyncError(404, 'Advertisement page not found', []));
        return res.status(200).json(new asyncResponse(200, 'Advertisement page fetched', { page }));
    });

    create = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const parsed = validateInput(req.body);
        if (!parsed.value) return res.status(400).json(new asyncError(400, parsed.error || 'Invalid advertisement page', []));
        try {
            const page = await AdvertisementPage.create({ ...parsed.value, created_by: req.User?.userId });
            return res.status(201).json(new asyncResponse(201, 'Advertisement page created', { page }));
        } catch (error: any) {
            if (error?.code === 11000) return res.status(409).json(new asyncError(409, 'That slug is already in use.', []));
            throw error;
        }
    });

    update = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const parsed = validateInput(req.body);
        if (!parsed.value) return res.status(400).json(new asyncError(400, parsed.error || 'Invalid advertisement page', []));
        const page = await AdvertisementPage.findById(req.params.id);
        if (!page) return res.status(404).json(new asyncError(404, 'Advertisement page not found', []));
        Object.assign(page, parsed.value);
        try {
            await page.save();
        } catch (error: any) {
            if (error?.code === 11000) return res.status(409).json(new asyncError(409, 'That slug is already in use.', []));
            throw error;
        }
        return res.status(200).json(new asyncResponse(200, 'Advertisement page updated', { page }));
    });

    setStatus = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const page = await AdvertisementPage.findById(req.params.id);
        if (!page) return res.status(404).json(new asyncError(404, 'Advertisement page not found', []));
        const status = req.params.status === 'published' ? 'published' : 'draft';
        page.status = status;
        page.published_at = status === 'published' ? new Date() : null;
        await page.save();
        return res.status(200).json(new asyncResponse(200, `Advertisement page ${status}`, { page }));
    });

    archive = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const page = await AdvertisementPage.findByIdAndUpdate(req.params.id, { status: 'archived' }, { new: true }).lean();
        if (!page) return res.status(404).json(new asyncError(404, 'Advertisement page not found', []));
        return res.status(200).json(new asyncResponse(200, 'Advertisement page archived', { page }));
    });

    public = asyncHandler(async (req: Request, res: Response): Promise<Response> => {
        const page = await AdvertisementPage.findOne({ slug: req.params.slug, status: 'published' })
            .select('-created_by -__v -updatedAt')
            .lean();
        if (!page) return res.status(404).json(new asyncError(404, 'Advertisement page not found', []));
        return res.status(200).json(new asyncResponse(200, 'Advertisement page fetched', { page }));
    });
}

export default new AdvertisementPageController();
