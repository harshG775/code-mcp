import { Toaster as Sonner, type ToasterProps } from "sonner";

function Toaster(props: ToasterProps) {
    return (
        <Sonner
            position="top-right"
            closeButton
            toastOptions={{
                classNames: {
                    toast: "!rounded-lg !border !bg-popover !text-popover-foreground !shadow-lg",
                    description: "!text-muted-foreground",
                },
            }}
            {...props}
        />
    );
}

export { Toaster };
