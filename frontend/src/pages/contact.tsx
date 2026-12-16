import { ContactDetails, Seo } from "@/components/SiteLayout";

export default function Contact() {
  return (
    <>
      <Seo
        title="Contact | Sixfern Software"
        description="Get in touch with Sixfern Software to discuss your project."
        path="/contact"
      />
      <div className="mx-auto grid max-w-5xl gap-16 px-6 py-20 md:grid-cols-3">
        <div>
          <h1 className="text-5xl font-semibold tracking-tight">Contact</h1>
          <div className="mt-10">
            <ContactDetails />
          </div>
        </div>
      </div>
    </>
  );
}
