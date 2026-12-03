export default function announceEnquiry(form) {
    if (typeof window === 'undefined') return;

    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({ event: 'enquiry_sent', form });
}
