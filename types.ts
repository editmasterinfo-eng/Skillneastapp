
export interface SiteConfig {
    telegramChannelLink?: string;
    telegramGroupLink?: string;
    skillNeastLogoUrl?: string;
    sliderHeaderPictureUrl?: string;
    defaultLectureThumbnail?: string;
    welcomePopup?: WelcomePopupConfig;
    telegramBanner?: TelegramBannerConfig;
    discoverNotice?: DiscoverNoticeConfig;
    bundlesRedirectUrl?: string;
    pdfsRedirectUrl?: string;
    [key: string]: any;
}

export interface WelcomePopupConfig {
    enabled: boolean;
    showOncePerSession: boolean;
    delay: number;
    imageUrl: string;
    title: string;
    description: string;
    features: string[];
    buttons: {
        text: string;
        link: string;
        isPrimary: boolean;
    }[];
}

export interface TelegramBannerConfig {
    enabled: boolean;
    superTitle: string;
    mainTitle: string;
    channels: string[];
    buttonText: string;
    buttonLink: string;
    footerText: string;
}

export interface DiscoverNoticeConfig {
    enabled: boolean;
    superTitle: string;
    mainTitle: string;
    points: string[];
    reactions: Record<string, number>;
}


export interface Lecture {
    name: string;
    link: string;
    thumbnail?: string;
    order: number;
    isSubModule?: boolean;
    modules?: Record<string, Module>;
}

export interface Resource {
    name: string;
    link: string;
    type: 'pdf' | 'zip' | 'rar' | 'txt' | 'other';
    order: number;
    isSubModule?: boolean;
    modules?: Record<string, Module>;
}

export interface Module {
    name: string;
    order: number;
    lectures?: Record<string, Lecture>;
    resources?: Record<string, Resource>;
}

export interface Batch {
    id: string;
    title: string;
    description: string;
    thumbnail: string;
    price: number | string;
    typeTag: 'free' | 'paid';
    statusTag: 'new' | 'old';
    language: string;
    headerColor: string;
    isVisible: boolean;
    modules: Record<string, Module>;
    order: number;
    categoryId: string;
    redirectLink?: string;
}

export interface Category {
    name: string;
    imageUrl: string;
    order: number;
    isVisible: boolean;
    batches: Record<string, Batch>;
}

export type AllCategories = Record<string, Category>;


export interface Notification {
    id: string;
    title: string;
    content: string;
    timestamp: number;
    icon?: string;
    button?: {
        text: string;
        link: string;
    };
    readBy?: Record<string, boolean>;
    type?: string;
    batchName?: string;
    categoryId?: string;
    batchId?: string;
}

export interface RequestedCourse {
    id: string;
    title: string;
    description: string;
    imageUrl: string;
    features: string[];
    button?: {
        text: string;
        link: string;
        target?: string;
    };
    reactions?: Record<string, string>; // userId: reactionType
    timestamp: number;
    enabled: boolean;
}
