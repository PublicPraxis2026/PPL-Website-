---
# /contact/press/ (p.153-154). The media email comes from site.json (pressEmail, falling back to
# contactEmail; S4). The press list link is the client's Airtable form (site.json pressListUrl).
# No releases exist yet, so only the client's empty-state text (p.154) is shown, reworded to point
# at Insights and this page. Changes are listed in docs/content-map/wording-changes.md.
title: Press And Media
tagline: Independent Thinking. Informed Comment. Fresh Perspectives.
introduction: For journalists exploring the systems and social issues shaping our lives, Public Praxis Lab offers research-informed perspectives grounded in people’s experiences.
actionsPlacement: before
actions:
  - id: media-enquiries
    heading: Contact Us About A Media Enquiry
    text:
      - We welcome enquiries on topics including equality and inclusion, systems change, leadership and decision-making, governance, civil society, public policy, community relationships, and crisis narratives.
      - Contact us for media enquiries, interview requests, expert comment, or further information about our work.
    includeIntro: 'To help us respond, please include:'
    include:
      - Your name and publication or broadcaster.
      - The subject of your enquiry.
      - Your deadline, including the time.
      - Whether you are seeking written comment, an interview, or background information.
      - Your preferred contact details.
    link:
      label: Email Us
      to: pressEmail
      subject: Media enquiry
  - id: stay-informed
    heading: Stay Informed
    text:
      - To receive future press releases and research announcements, join our press mailing list.
    link:
      label: Join Our Press Mailing List
      to: pressListUrl
---

## Press Releases

Our latest announcements will appear here. In the meantime, explore [our insights](/insights/) or [contact us with your enquiry](#media-enquiries).
