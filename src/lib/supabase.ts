// ملف مؤقت لدعم الانتقال إلى السيرفر المحلي
export const supabase = {
    from: (table: string) => ({
        select: (query?: string) => ({
            eq: (column: string, value: any) => ({
                maybeSingle: async () => {
                    try {
                        const res = await fetch(`http://localhost:5000/api/${table}`);
                        const data = await res.json();
                        const item = Array.isArray(data) ? data.find((i: any) => i[column] === value) : null;
                        return { data: item || null, error: null };
                    } catch (err) {
                        return { data: null, error: err };
                    }
                },
            }),
        }),
    }),
};