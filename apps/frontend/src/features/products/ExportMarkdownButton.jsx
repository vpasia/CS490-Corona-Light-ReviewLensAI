import { Button } from '@/components/ui/button';
import { analysisToMarkdown } from './reviewMarkdown';


export default function ExportMarkdownButton({ product, reviews, history }) {
    function handleExportMarkdown() {
        const markdownAnalysis = analysisToMarkdown(product, reviews, history);

        const filename = (product?.productName?.toLowerCase().trim().replace(/\s+/g, "-") ?? "export") + "-analysis.md";

        const blob = new Blob([markdownAnalysis], { type: "text/markdown;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();

        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }


    return (
    <section
        aria-labelledby="remove-product-heading"
        className="flex flex-col gap-3 rounded-lg border border-[#E5E5E5] p-6"
    >
        <div className="flex flex-col gap-1">
        <h2 id="remove-product-heading" className="text-lg font-semibold text-[#1F1F1F]">
            Generate Analysis Summary
        </h2>
        <p className="text-sm text-[#6B6B6B]">
            Generates a human-readable markdown summary of the current analysis.
        </p>
        </div>

        <Button className="h-10 w-fit px-4" onClick={handleExportMarkdown}>
            Download Markdown Summary
        </Button>
    </section>
);
}
