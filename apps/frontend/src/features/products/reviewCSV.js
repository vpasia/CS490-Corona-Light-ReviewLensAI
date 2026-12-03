export function reviewsToCSV(reviews) {
    const headers = ["rating", "title", "text", "reviewerName", "sourceReviewId"];

    const rows = reviews.map(review => 
        headers.map(field => {
            const escaped = String(review[field] ?? "").replace(/"/g, '""');
            return `"${escaped}"`;
        }).join(",")
    );

    return [headers.join(","), ...rows].join('\n');
}