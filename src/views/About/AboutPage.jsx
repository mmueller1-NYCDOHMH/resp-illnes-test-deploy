import React, { useMemo } from "react";
import { PageStateProvider } from "../../components/hooks/usePageState";
import AboutPageLayout from "../../components/layout/AboutPageLayout";
import buildAboutPageConfig from "../config/AboutPage.config";

const AboutPage = () => {
  const aboutPageConfig = useMemo(() => buildAboutPageConfig(), []);
  return (
    <PageStateProvider enableVirusToggle={false} enableDataTypeToggle={false}>
      <AboutPageLayout config={aboutPageConfig} />
    </PageStateProvider>
  );
};

export default AboutPage;
